const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { createApp } = require('../app');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const { FRAGRANCE_CATEGORIES } = require('../config/fragrances');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');

let replica, app, client, administrator, categories, supplier, perfume;
let sequence = 0;

function tokenFrom(response) {
  const token = response.text.match(/name="_csrf" value="([a-f\d]{64})"/);
  assert.ok(token, 'A protected form must render its CSRF token.');
  return token[1];
}

async function post(route, fields) {
  const form = await client.get('/products/new').expect(200);
  return client
    .post(route)
    .type('form')
    .send({ _csrf: tokenFrom(form), ...fields });
}

function fields(changes = {}) {
  return {
    name: 'Citrus Reverie',
    sku: `FRAGRANCE-${++sequence}`,
    brand: 'Atelier [Blue]',
    volumeMl: '50.50',
    concentration: 'EDP',
    sellingPrice: '1499.95',
    cost: '800.25',
    category: String(categories[0]._id),
    supplier: String(supplier._id),
    unit: 'bottle',
    reorderLevel: '3',
    initialStock: '6',
    description: 'Fictional citrus fragrance',
    ...changes,
  };
}

function modelFields(changes = {}) {
  return {
    name: 'Search fragrance',
    sku: `MODEL-FRAGRANCE-${++sequence}`,
    brand: 'Harbor [Atelier]',
    volumeMl: 100,
    concentration: 'EDT',
    sellingPriceCentavos: 99900,
    costCentavos: 60000,
    category: categories[0]._id,
    supplier: supplier._id,
    unit: 'bottle',
    reorderLevel: 3,
    ...changes,
  };
}

before(
  async () => {
    replica = await MongoMemoryReplSet.create({
      binary: {
        version: '7.0.24',
        downloadDir: path.join(__dirname, '..', '.cache', 'mongodb-binaries'),
      },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    await connectDatabase(replica.getUri('inventra_fragrance_test'));
    await initializeModels();
    administrator = await User.create({
      name: 'Fragrance Administrator',
      email: 'fragrance@test.example',
      role: 'admin',
      passwordHash: await bcrypt.hash('FragranceTest123', 12),
    });
    categories = await Category.create(
      FRAGRANCE_CATEGORIES.map((name) => ({ name, nameKey: name.toLowerCase() }))
    );
    supplier = await Supplier.create({
      name: 'Fragrance Supplier',
      nameKey: 'fragrance supplier',
    });
    app = createApp({
      nodeEnv: 'test',
      production: false,
      sessionSecret: crypto.randomBytes(48).toString('hex'),
      encryptionKey: crypto.randomBytes(32).toString('hex'),
    });
    client = request.agent(app);
    const login = await client.get('/login').expect(200);
    await client
      .post('/login')
      .type('form')
      .send({
        _csrf: tokenFrom(login),
        email: administrator.email,
        password: 'FragranceTest123',
      })
      .expect(303);
  },
  { timeout: 300000 }
);

after(async () => {
  if (app) await app.locals.sessionStore.close();
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

test('a fragrance profile round-trips through the form, database, detail view and opening stock', async () => {
  const form = await client.get('/products/new').expect(200);
  for (const field of ['brand', 'volumeMl', 'concentration', 'sellingPrice'])
    assert.ok(form.text.includes(`name="${field}"`), `The form must include ${field}.`);
  for (const name of FRAGRANCE_CATEGORIES) assert.ok(form.text.includes(name));
  const submitted = fields({ brand: '  Atelier [Blue]  ' });
  const created = await post('/products', submitted);
  assert.equal(created.status, 303);
  perfume = await Product.findOne({ sku: submitted.sku }).lean();
  assert.equal(created.headers.location, `/products/${perfume._id}`);
  assert.equal(perfume.brand, 'Atelier [Blue]');
  assert.equal(perfume.volumeMl, 50.5);
  assert.equal(perfume.concentration, 'EDP');
  assert.equal(perfume.costCentavos, 80025);
  assert.equal(perfume.sellingPriceCentavos, 149995);
  assert.equal(perfume.unit, 'bottle');
  assert.equal(perfume.quantity, 6);
  const opening = await StockMovement.find({ product: perfume._id }).lean();
  assert.equal(opening.length, 1);
  assert.equal(opening[0].quantity, 6);
  assert.equal(opening[0].balanceAfter, 6);
  assert.equal(String(opening[0].performedBy), String(administrator._id));
  const detail = await client.get(`/products/${perfume._id}`).expect(200);
  assert.ok(detail.text.includes('Atelier [Blue]'));
  assert.match(detail.text, /50\.5/);
  assert.match(detail.text, /EDP/);
  assert.match(detail.text, /1,499\.95/);
  const edit = await client.get(`/products/${perfume._id}/edit`).expect(200);
  assert.match(edit.text, /value="1499\.95"/);
});

test('incomplete and invalid fragrance profiles never create inventory or opening movements', async () => {
  const productsBefore = await Product.countDocuments();
  const movementsBefore = await StockMovement.countDocuments();
  const invalid = [
    [{ brand: '' }, /Brand/],
    [{ brand: 'x'.repeat(81) }, /Brand/],
    [{ brand: ['One', 'Two'] }, /Brand/],
    [{ volumeMl: '0' }, /Bottle size/],
    [{ volumeMl: '0.5' }, /Bottle size/],
    [{ volumeMl: '2000.01' }, /Bottle size/],
    [{ volumeMl: '1.234' }, /Bottle size/],
    [{ volumeMl: '1e2' }, /Bottle size/],
    [{ volumeMl: 'NaN' }, /Bottle size/],
    [{ concentration: 'Unknown' }, /concentration/],
    [{ concentration: ['EDP', 'EDT'] }, /concentration/],
    [{ sellingPrice: '-1' }, /Selling price/],
    [{ sellingPrice: '1.001' }, /Selling price/],
    [{ sellingPrice: '1000000.01' }, /Selling price/],
    [{ sellingPrice: 'Infinity' }, /Selling price/],
    [{ sellingPrice: '' }, /Selling price/],
    [{ brand: '', volumeMl: '', concentration: '', sellingPrice: '' }, /Brand/],
  ];
  for (const [changes, message] of invalid) {
    const response = await post('/products', fields(changes));
    assert.equal(response.status, 400, JSON.stringify(changes));
    assert.match(response.text, message);
    assert.match(response.text, /data-fragrance-profile="required"/);
    assert.equal(await Product.countDocuments(), productsBefore);
    assert.equal(await StockMovement.countDocuments(), movementsBefore);
  }
  const omittedProfile = fields();
  for (const field of ['brand', 'volumeMl', 'concentration', 'sellingPrice'])
    delete omittedProfile[field];
  const omitted = await post('/products', omittedProfile);
  assert.equal(
    omitted.status,
    400,
    'All new inventory must have a complete fragrance profile.'
  );
  assert.match(omitted.text, /Brand/);
  assert.equal(await Product.countDocuments(), productsBefore);
  assert.equal(await StockMovement.countDocuments(), movementsBefore);
});

test('editing perfume metadata preserves stock and supports exact decimal size and zero retail price', async () => {
  const response = await post(
    `/products/${perfume._id}/edit`,
    fields({
      name: 'Updated Citrus Reverie',
      sku: perfume.sku,
      brand: 'Updated Atelier',
      volumeMl: '1.10',
      concentration: 'Extrait',
      sellingPrice: '0.00',
      initialStock: '900',
      quantity: '900',
    })
  );
  assert.equal(response.status, 303);
  const updated = await Product.findById(perfume._id).lean();
  assert.equal(updated.brand, 'Updated Atelier');
  assert.equal(updated.volumeMl, 1.1);
  assert.equal(updated.concentration, 'Extrait');
  assert.equal(updated.sellingPriceCentavos, 0);
  assert.equal(updated.quantity, 6);
  assert.equal(await StockMovement.countDocuments({ product: perfume._id }), 1);
  const rejected = await post(
    `/products/${perfume._id}/edit`,
    fields({
      sku: perfume.sku,
      brand: '',
      volumeMl: '',
      concentration: '',
      sellingPrice: '',
    })
  );
  assert.equal(
    rejected.status,
    400,
    'An existing perfume profile cannot be emptied by bypassing form validation.'
  );
  assert.match(rejected.text, /data-fragrance-profile="required"/);
  assert.equal((await Product.findById(perfume._id)).brand, 'Updated Atelier');

  const legacyClient = fields({ sku: perfume.sku, name: 'Updated through an older client' });
  for (const field of ['brand', 'volumeMl', 'concentration', 'sellingPrice'])
    delete legacyClient[field];
  assert.equal((await post(`/products/${perfume._id}/edit`, legacyClient)).status, 303);
  const preserved = await Product.findById(perfume._id).lean();
  assert.equal(preserved.brand, 'Updated Atelier');
  assert.equal(preserved.volumeMl, 1.1);
  assert.equal(preserved.sellingPriceCentavos, 0);
});

test('fragrance search and combined brand, category and concentration filters return the matching products', async () => {
  const [first, second, third] = await Product.create([
    modelFields({ sku: 'FILTER-HARBOR-EDT', category: categories[0]._id }),
    modelFields({
      sku: 'FILTER-HARBOR-EDP',
      concentration: 'EDP',
      category: categories[1]._id,
    }),
    modelFields({
      sku: 'FILTER-NORTH-OIL',
      brand: 'North House',
      concentration: 'Perfume Oil',
      category: categories[2]._id,
    }),
  ]);
  const search = await client.get('/products').query({ q: '[Atelier]' }).expect(200);
  assert.ok(search.text.includes(first.sku) && search.text.includes(second.sku));
  assert.ok(!search.text.includes(third.sku));
  const concentrationSearch = await client
    .get('/products')
    .query({ q: 'Perfume Oil' })
    .expect(200);
  assert.ok(concentrationSearch.text.includes(third.sku));
  assert.ok(!concentrationSearch.text.includes(first.sku));
  const filtered = await client
    .get('/products')
    .query({
      brand: 'harbor [atelier]',
      concentration: 'EDP',
      category: String(categories[1]._id),
    })
    .expect(200);
  assert.ok(filtered.text.includes(second.sku));
  assert.ok(!filtered.text.includes(first.sku) && !filtered.text.includes(third.sku));
  const exact = await client.get('/products').query({ brand: 'North' }).expect(200);
  assert.ok(
    !exact.text.includes(third.sku),
    'Brand filtering must match the complete brand, not a prefix.'
  );
  await client.get('/products?concentration=invalid').expect(400);
});

test('legacy inventory stays readable and editable through All inventory without fabricated perfume metadata', async () => {
  const id = new mongoose.Types.ObjectId();
  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  await Product.collection.insertOne({
    _id: id,
    name: 'Legacy keyboard',
    sku: 'LEGACY-KEYBOARD',
    description: 'Preserved original inventory',
    category: categories[0]._id,
    supplier: supplier._id,
    unit: 'pcs',
    costCentavos: 15000,
    quantity: 4,
    reorderLevel: 1,
    revision: 0,
    createdAt,
    updatedAt: createdAt,
  });
  const movement = await StockMovement.create({
    product: id,
    type: 'in',
    quantity: 4,
    balanceAfter: 4,
    reason: 'Preserved legacy opening stock',
    performedBy: administrator._id,
    requestId: crypto.randomUUID(),
  });
  const fragrances = await client.get('/products').expect(200);
  assert.ok(!fragrances.text.includes('LEGACY-KEYBOARD'));
  const all = await client.get('/products?catalog=all&q=LEGACY-KEYBOARD').expect(200);
  assert.ok(all.text.includes('LEGACY-KEYBOARD'));
  await client.get(`/products/${id}`).expect(200);
  const legacyForm = await client.get(`/products/${id}/edit`).expect(200);
  assert.match(legacyForm.text, /data-fragrance-profile="legacy"/);
  const edit = fields({
    name: 'Preserved keyboard updated',
    sku: 'LEGACY-KEYBOARD',
    unit: 'pcs',
    cost: '175.00',
    brand: '',
    volumeMl: '',
    concentration: '',
    sellingPrice: '',
    initialStock: '100',
  });
  const partialProfile = await post(`/products/${id}/edit`, {
    ...edit,
    brand: 'Unfinished perfume profile',
  });
  assert.equal(partialProfile.status, 400);
  assert.match(partialProfile.text, /data-fragrance-profile="legacy"/);
  assert.equal((await Product.findById(id)).quantity, 4);
  assert.equal((await post(`/products/${id}/edit`, edit)).status, 303);
  const saved = await Product.findById(id).lean();
  assert.equal(saved.quantity, 4);
  assert.equal(saved.unit, 'pcs');
  assert.equal(saved.costCentavos, 17500);
  assert.equal(saved.brand, '');
  assert.equal(saved.volumeMl, null);
  assert.equal(saved.concentration, '');
  assert.equal(saved.sellingPriceCentavos, null);
  assert.equal(saved.createdAt.getTime(), createdAt.getTime());
  assert.equal(await StockMovement.countDocuments({ product: id }), 1);
  assert.equal((await StockMovement.findById(movement._id)).balanceAfter, 4);
});

test('bottle stock and its history remain valid when an administrator deletes a fragrance', async () => {
  assert.equal((await post(`/products/${perfume._id}/delete`, {})).status, 303);
  assert.equal(await Product.findById(perfume._id), null);
  const history = await StockMovement.findOne({ product: perfume._id }).lean();
  assert.equal(history.productSnapshot.unit, 'bottle');
  assert.equal(history.productSnapshot.sku, perfume.sku);
  assert.equal(history.quantity, 6);
  const page = await client.get('/movements').query({ q: perfume.sku }).expect(200);
  assert.ok(page.text.includes(perfume.sku));
  assert.match(page.text, /Deleted product/);
});

test('Mongoose validates perfume fields independently and retains optional defaults for older records', async () => {
  for (const changes of [
    { brand: 'x'.repeat(81) },
    { volumeMl: 0 },
    { volumeMl: 2001 },
    { volumeMl: 1.234 },
    { concentration: 'Unknown' },
    { sellingPriceCentavos: -1 },
    { sellingPriceCentavos: 1.5 },
    { sellingPriceCentavos: 100000001 },
  ])
    await assert.rejects(new Product(modelFields(changes)).validate(), {
      name: 'ValidationError',
    });
  for (const volumeMl of [1, 1.1, 12.55, 2000])
    await new Product(modelFields({ volumeMl })).validate();
  const legacy = modelFields();
  for (const field of ['brand', 'volumeMl', 'concentration', 'sellingPriceCentavos'])
    delete legacy[field];
  const old = new Product(legacy);
  await old.validate();
  assert.equal(old.brand, '');
  assert.equal(old.volumeMl, null);
  assert.equal(old.concentration, '');
  assert.equal(old.sellingPriceCentavos, null);
});

test('live revision detects every perfume profile change even without updated timestamps', async () => {
  const saved = await Product.create(modelFields());
  let previous = (await client.get('/api/sync').expect(200)).body.revision;
  for (const changes of [
    { brand: 'Changed live brand' },
    { volumeMl: 75.25 },
    { concentration: 'Parfum' },
    { sellingPriceCentavos: 149900 },
    { pricingPending: true },
  ]) {
    await Product.updateOne({ _id: saved._id }, { $set: changes }, { timestamps: false });
    const current = (await client.get('/api/sync').expect(200)).body.revision;
    assert.notEqual(current, previous, `Live updates must detect ${Object.keys(changes)[0]}.`);
    previous = current;
  }
});

test('pending prices stay distinct from zero prices across catalog layouts, filters and a validated edit', async () => {
  const pending = await Product.create(
    modelFields({
      sku: 'PENDING-PRICES',
      name: 'Pending perfume',
      brand: 'Pending House',
      costCentavos: 0,
      sellingPriceCentavos: 0,
      pricingPending: true,
    })
  );
  for (const view of ['grid', 'table']) {
    const response = await client
      .get('/products')
      .query({ view, pricing: 'pending', brand: 'Pending House' })
      .expect(200);
    assert.ok(response.text.includes(pending.sku));
    assert.match(response.text, /Not set/);
    assert.ok(response.text.includes('Delete Pending perfume'));
    assert.ok(!response.text.includes('LEGACY-KEYBOARD'));
    assert.ok(response.text.includes(`view=${view === 'grid' ? 'table' : 'grid'}`));
  }
  const detail = await client.get(`/products/${pending._id}`).expect(200);
  assert.match(detail.text, /Awaiting pricing/);
  const edit = await client.get(`/products/${pending._id}/edit`).expect(200);
  assert.match(edit.text, /name="sellingPrice"[\s\S]*?value=""/);
  assert.match(edit.text, /name="cost"[\s\S]*?value=""/);
  const olderClient = fields({ sku: pending.sku });
  for (const field of ['brand', 'volumeMl', 'concentration', 'sellingPrice'])
    delete olderClient[field];
  assert.equal((await post(`/products/${pending._id}/edit`, olderClient)).status, 303);
  assert.equal((await Product.findById(pending._id)).pricingPending, true);
  assert.equal(
    (
      await post(
        `/products/${pending._id}/edit`,
        fields({
          sku: pending.sku,
          name: pending.name,
          brand: pending.brand,
          cost: '1000.00',
          sellingPrice: '0.00',
        })
      )
    ).status,
    303
  );
  const updated = await Product.findById(pending._id).lean();
  assert.equal(updated.pricingPending, false);
  assert.equal(updated.sellingPriceCentavos, 0, 'A deliberately entered zero price is valid.');
  const filtered = await client
    .get('/products?pricing=pending&brand=Pending%20House')
    .expect(200);
  assert.ok(!filtered.text.includes(pending.sku));
});
