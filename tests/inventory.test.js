const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { createApp } = require('../app');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { encrypt, decrypt } = require('../utils/encryption');
const { recordMovement, saveProduct, deleteProduct, deleteReference } = require('../services/inventory');

let replica, app, admin, staff, adminUser, staffUser, category, supplier, product;
const key = crypto.randomBytes(32).toString('hex');
const tokenFrom = (response) => {
  const match = response.text.match(/name="_csrf" value="([a-f\d]+)"/);
  assert.ok(match, 'CSRF token should be rendered');
  return match[1];
};
async function csrf(agent, route = '/dashboard') {
  return tokenFrom(await agent.get(route).expect(200));
}
async function post(agent, route, fields, source = '/dashboard') {
  const token = await csrf(agent, source);
  return agent
    .post(route)
    .type('form')
    .send({ _csrf: token, ...fields });
}
const productFields = () => ({
  name: 'Test keyboard',
  sku: 'TEST-001',
  category: String(category._id),
  supplier: String(supplier._id),
  unit: 'pcs',
  cost: '250.50',
  reorderLevel: '3',
  description: 'Test product',
  brand: 'Test Atelier',
  volumeMl: '50',
  concentration: 'EDP',
  sellingPrice: '399.00',
  sellingPriceCentavos: 39900,
});
const movementFields = (changes = {}) => ({
  product: String(product._id),
  type: 'in',
  quantity: '10',
  reference: 'TEST-PO',
  reason: 'Integration test stock',
  requestId: crypto.randomUUID(),
  ...changes,
});

before(
  async () => {
    replica = await MongoMemoryReplSet.create({
      binary: {
        version: '7.0.24',
        downloadDir: path.join(__dirname, '..', '.cache', 'mongodb-binaries'),
      },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    await connectDatabase(replica.getUri('inventra_test'));
    await initializeModels();
    [adminUser, staffUser] = await User.create([
      {
        _id: new mongoose.Types.ObjectId('abcdefabcdefabcdefabcdef'),
        name: 'Test Admin',
        email: 'admin@test.example',
        role: 'admin',
        passwordHash: await bcrypt.hash('AdminTest123', 12),
      },
      {
        name: 'Test Staff',
        email: 'staff@test.example',
        role: 'staff',
        passwordHash: await bcrypt.hash('StaffTest123', 12),
      },
    ]);
    app = createApp({
      nodeEnv: 'test',
      production: false,
      sessionSecret: crypto.randomBytes(48).toString('hex'),
      encryptionKey: key,
    });
    admin = request.agent(app);
    staff = request.agent(app);
  },
  { timeout: 300000 }
);

after(async () => {
  if (app) await app.locals.sessionStore.close();
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

test('private routes redirect to login and every mutation requires CSRF', async () => {
  await request(app).get('/products').expect(302).expect('Location', '/login');
  await request(app)
    .post('/login')
    .type('form')
    .send({ email: 'admin@test.example', password: 'AdminTest123' })
    .expect(403);
  const client = request.agent(app);
  await client.get('/login');
  await client
    .post('/login')
    .type('form')
    .send({ _csrf: 'é'.repeat(64) })
    .expect(403);
});

test('login verifies bcrypt, regenerates the session, and persists it in MongoDB', async () => {
  const first = await admin.get('/login').expect(200);
  const oldCookie = first.headers['set-cookie'][0].split(';')[0];
  await admin
    .post('/login')
    .type('form')
    .send({ _csrf: tokenFrom(first), email: 'admin@test.example', password: 'WrongPassword' })
    .expect(401);
  const login = await admin
    .post('/login')
    .type('form')
    .send({
      _csrf: await csrf(admin, '/login'),
      email: 'ADMIN@test.example',
      password: 'AdminTest123',
    })
    .expect(303)
    .expect('Location', '/dashboard');
  assert.notEqual(login.headers['set-cookie'][0].split(';')[0], oldCookie);
  assert.match(login.headers['set-cookie'][0], /HttpOnly/);
  assert.match(login.headers['set-cookie'][0], /SameSite=Lax/);
  await admin.get('/dashboard').expect(200);
  assert.ok((await mongoose.connection.db.collection('sessions').countDocuments()) > 0);
  await post(
    staff,
    '/login',
    { email: 'staff@test.example', password: 'StaffTest123' },
    '/login'
  ).then((res) => assert.equal(res.status, 303));
  const saved = await User.findById(adminUser._id).select('+passwordHash');
  assert.match(saved.passwordHash, /^\$2[aby]\$12\$/);
  assert.equal(await bcrypt.compare('AdminTest123', saved.passwordHash), true);
});

test('Vercel response helpers cannot replay login, logout, or protected POST requests', async () => {
  const requests = [];
  const redirectStatuses = [];
  const hosted = (req, res) => {
    requests.push(`${req.method} ${req.url}`);
    // Vercel adds this own property before Express installs its response prototype.
    // Its one-argument default is 307, which preserves a POST body on redirect.
    res.redirect = (statusOrUrl, url) => {
      const status = typeof statusOrUrl === 'string' ? 307 : statusOrUrl;
      const destination = typeof statusOrUrl === 'string' ? statusOrUrl : url;
      redirectStatuses.push(status);
      res.writeHead(status, { Location: destination });
      res.end();
      return res;
    };
    if (req.url === '/platform-default') return res.redirect('/login');
    app(req, res);
  };
  const client = request.agent(hosted);
  await client.get('/platform-default').expect(307).expect('Location', '/login');
  const loginPage = await client.get('/login').expect(200);
  requests.length = 0;
  redirectStatuses.length = 0;
  const signedIn = await client
    .post('/login')
    .type('form')
    .send({
      _csrf: tokenFrom(loginPage),
      email: 'admin@test.example',
      password: 'AdminTest123',
    })
    .redirects(1)
    .expect(200);
  assert.deepEqual(redirectStatuses, [303]);
  assert.deepEqual(requests, ['POST /login', 'GET /dashboard']);
  assert.match(signedIn.text, /WELCOME BACK, TEST/);
  assert.doesNotMatch(signedIn.text, /Form expired/);
  const dashboard = await client.get('/dashboard').expect(200);
  requests.length = 0;
  redirectStatuses.length = 0;
  const signedOut = await client
    .post('/logout')
    .type('form')
    .send({ _csrf: tokenFrom(dashboard) })
    .redirects(1)
    .expect(200);
  assert.deepEqual(redirectStatuses, [303]);
  assert.deepEqual(requests, ['POST /logout', 'GET /login']);
  assert.match(signedOut.text, /Sign in to Inventra/);
  await client.get('/dashboard').expect(302).expect('Location', '/login');

  const guest = request.agent(hosted);
  const guestLogin = await guest.get('/login').expect(200);
  requests.length = 0;
  redirectStatuses.length = 0;
  await guest
    .post('/products')
    .type('form')
    .send({ _csrf: tokenFrom(guestLogin), name: 'Must not be created' })
    .redirects(1)
    .expect(200);
  assert.deepEqual(redirectStatuses, [303]);
  assert.deepEqual(requests, ['POST /products', 'GET /login']);
  assert.equal(await Product.countDocuments(), 0);
});

test('categories and suppliers support create, read, edit and validation', async () => {
  assert.equal(
    (await post(admin, '/categories', { name: 'Electronics', description: 'Test category' }))
      .status,
    303
  );
  category = await Category.findOne({ name: 'Electronics' });
  assert.equal((await post(admin, '/categories', { name: 'electronics' })).status, 400);
  assert.equal(
    (
      await post(admin, `/categories/${category._id}/edit`, {
        name: 'Electronics',
        description: 'Updated description',
      })
    ).status,
    303
  );
  assert.equal(
    (
      await post(admin, '/suppliers', {
        name: 'Test Supplier',
        email: 'orders@supplier.example',
        phone: 'DEMO',
        contactPerson: 'Sam Test',
        address: 'Fictional address',
        privateNotes: 'Fictional payment instructions',
      })
    ).status,
    303
  );
  supplier = await Supplier.findOne({ name: 'Test Supplier' });
  const stored = await Supplier.findById(supplier._id).select('+privateNotesEncrypted');
  assert.ok(!stored.privateNotesEncrypted.includes('Fictional payment'));
  assert.equal(decrypt(stored.privateNotesEncrypted, key), 'Fictional payment instructions');
  const page = await admin.get(`/suppliers/${supplier._id}`).expect(200);
  assert.ok(page.text.includes('Fictional payment instructions'));
  await admin.get(`/categories/${category._id}`).expect(200);
});

test('staff can edit supplier contacts without seeing or overwriting encrypted notes', async () => {
  const page = await staff.get(`/suppliers/${supplier._id}/edit`).expect(200);
  assert.ok(!page.text.includes('Fictional payment instructions'));
  assert.ok(!page.text.includes('name="privateNotes"'));
  assert.equal(
    (
      await post(staff, `/suppliers/${supplier._id}/edit`, {
        name: 'Test Supplier',
        email: 'new@supplier.example',
        privateNotes: 'tampered',
        privateNotesEncrypted: 'tampered',
      })
    ).status,
    303
  );
  const stored = await Supplier.findById(supplier._id).select('+privateNotesEncrypted');
  assert.equal(decrypt(stored.privateNotesEncrypted, key), 'Fictional payment instructions');
  assert.equal(stored.email, 'new@supplier.example');
});

test('products validate input, reject missing relationships and duplicate SKUs, and populate details', async () => {
  assert.equal((await post(admin, '/products', { ...productFields(), cost: '-1' })).status, 400);
  assert.equal(
    (await post(admin, '/products', { ...productFields(), reorderLevel: '1.5' })).status,
    400
  );
  assert.equal(
    (
      await post(admin, '/products', {
        ...productFields(),
        category: String(new mongoose.Types.ObjectId()),
      })
    ).status,
    404
  );
  assert.equal(await Product.countDocuments(), 0);
  const response = await post(admin, '/products', { ...productFields(), quantity: '999' });
  assert.equal(response.status, 303);
  product = await Product.findOne({ sku: 'TEST-001' });
  assert.equal(product.quantity, 0, 'Mass assignment cannot change stock');
  assert.equal(product.costCentavos, 25050);
  const page = await admin.get(`/products/${product._id}`).expect(200);
  assert.ok(page.text.includes('Electronics') && page.text.includes('Test Supplier'));
  assert.equal((await post(admin, '/products', productFields())).status, 400);
  assert.equal(
    (
      await post(staff, `/products/${product._id}/edit`, {
        ...productFields(),
        name: 'Updated keyboard',
        quantity: '100',
      })
    ).status,
    303
  );
  assert.equal((await Product.findById(product._id)).quantity, 0);
});

test('stock in/out, insufficient stock, and double submission preserve the correct balance', async () => {
  const incoming = movementFields();
  assert.equal((await post(staff, '/movements', incoming)).status, 303);
  assert.equal((await post(staff, '/movements', incoming)).status, 303);
  assert.equal((await Product.findById(product._id)).quantity, 10);
  assert.equal(await StockMovement.countDocuments(), 1);
  assert.equal(
    (await post(staff, '/movements', movementFields({ type: 'out', quantity: '4' }))).status,
    303
  );
  assert.equal(
    (await post(staff, '/movements', movementFields({ type: 'out', quantity: '7' }))).status,
    400
  );
  assert.equal((await post(staff, '/movements', movementFields({ quantity: '1.5' }))).status, 400);
  assert.equal((await Product.findById(product._id)).quantity, 6);
  assert.equal(await StockMovement.countDocuments(), 2);
});

test('concurrent stock-out requests cannot oversell available inventory', async () => {
  const attempts = await Promise.allSettled(
    [1, 2].map(() =>
      recordMovement({ ...movementFields({ type: 'out', quantity: 4 }), quantity: 4 }, staffUser)
    )
  );
  assert.equal(attempts.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(attempts.filter((result) => result.status === 'rejected').length, 1);
  assert.equal((await Product.findById(product._id)).quantity, 2);
  assert.equal(await StockMovement.countDocuments(), 3);
});

test('only admins may adjust stock, delete records, or manage accounts', async () => {
  await staff.get('/users').expect(403);
  assert.equal(
    (await post(staff, '/users', { name: 'Injected Admin', role: 'admin' })).status,
    403
  );
  assert.equal(
    (await post(staff, '/movements', movementFields({ type: 'adjustment', quantity: '1' }))).status,
    403
  );
  assert.equal((await post(staff, `/products/${product._id}/delete`, {})).status, 403);
  assert.equal(
    (await post(admin, '/movements', movementFields({ type: 'adjustment', quantity: '-1' })))
      .status,
    303
  );
  assert.equal((await Product.findById(product._id)).quantity, 1);
  assert.equal(
    (await post(admin, '/movements', movementFields({ type: 'adjustment', quantity: '-2' })))
      .status,
    400
  );
});

test('referenced catalog records are protected and unused products can be deleted', async () => {
  assert.equal((await post(admin, `/categories/${category._id}/delete`, {})).status, 409);
  assert.equal((await post(admin, `/suppliers/${supplier._id}/delete`, {})).status, 409);
  const unused = await saveProduct(null, {
    ...productFields(),
    sku: 'UNUSED-001',
    costCentavos: 100,
    reorderLevel: 0,
  });
  assert.equal((await post(admin, `/products/${unused._id}/delete`, {})).status, 303);
  assert.equal(await Product.findById(unused._id), null);
  const emptyCategory = await Category.create({
    name: 'Unused category',
    nameKey: 'unused category',
  });
  const emptySupplier = await Supplier.create({
    name: 'Unused supplier',
    nameKey: 'unused supplier',
  });
  assert.equal((await post(admin, `/categories/${emptyCategory._id}/delete`, {})).status, 303);
  assert.equal((await post(admin, `/suppliers/${emptySupplier._id}/delete`, {})).status, 303);
});

test('search, filters, pagination, forms and error pages render correctly', async () => {
  const search = await admin.get('/products?q=Updated&status=low').expect(200);
  assert.ok(search.text.includes('Updated keyboard'));
  const escaped = await admin.get('/products?q=%5B').expect(200);
  assert.match(escaped.text, /class="empty-state"/);
  assert.ok(!escaped.text.includes('Updated keyboard'));
  for (const route of [
    '/products/new',
    `/products/${product._id}/edit`,
    '/categories',
    '/categories/new',
    `/categories/${category._id}/edit`,
    '/suppliers',
    '/suppliers/new',
    '/movements',
    '/movements?type=out&q=keyboard',
    '/movements/new',
    '/users',
    '/users/new',
    `/users/${staffUser._id}/edit`,
  ])
    await admin.get(route).expect(200);
  await admin.get('/products/not-an-id').expect(400);
  await admin.get(`/products/${new mongoose.Types.ObjectId()}`).expect(404);
  await admin.get('/does-not-exist').expect(404);
  await request(app).get('/assets/css/app.css').expect(200);
  await request(app).get('/vendor/bootstrap.min.css').expect(200);
});

test('out-of-range listing pages return to a valid page and preserve filters', async () => {
  for (const route of [
    '/products?page=2',
    `/products?q=Updated&category=${category._id}&status=low&page=2`,
    '/categories?q=Electronics&page=2',
    '/suppliers?q=Test&page=2',
    '/movements?type=out&q=keyboard&page=2',
  ]) {
    const location = route.replace('page=2', 'page=1');
    await admin.get(route).expect(302).expect('Location', location);
    await admin.get(location).expect(200);
  }
});

test('adding initial stock saves its balance and exactly one stock-in with the creator', async () => {
  const form = await staff.get('/products/new').expect(200);
  assert.match(form.text, /name="initialStock"/);
  for (const [unit, quantity, actor, user] of [
    ['pcs', 25, staff, staffUser],
    ['box', 3, admin, adminUser],
    ['set', 1000000, admin, adminUser],
  ]) {
    const fields = {
      ...productFields(),
      name: `Opening ${unit} product`,
      sku: `OPEN-${unit.toUpperCase()}`,
      unit,
      initialStock: String(quantity),
      quantity: '999999',
    };
    const created = await post(actor, '/products', fields, '/products/new');
    assert.equal(created.status, 303);
    const saved = await Product.findOne({ sku: fields.sku }).lean();
    assert.equal(created.headers.location, `/products/${saved._id}`);
    assert.equal(saved.quantity, quantity);
    assert.equal(saved.unit, unit);
    const movements = await StockMovement.find({ product: saved._id }).lean();
    assert.equal(movements.length, 1);
    assert.equal(movements[0].type, 'in');
    assert.equal(movements[0].quantity, quantity);
    assert.equal(movements[0].balanceAfter, quantity);
    assert.equal(String(movements[0].performedBy), String(user._id));
    const detail = await actor.get(`/products/${saved._id}`).expect(200);
    assert.match(detail.text, /Opening stock/);
    assert.equal((await post(actor, '/products', fields, '/products/new')).status, 400);
    assert.equal((await Product.findById(saved._id)).quantity, quantity);
    assert.equal(await StockMovement.countDocuments({ product: saved._id }), 1);
    const edit = await actor.get(`/products/${saved._id}/edit`).expect(200);
    assert.doesNotMatch(edit.text, /name="initialStock"/);
    const updated = await post(actor, `/products/${saved._id}/edit`, {
      ...fields, name: `${fields.name} updated`, initialStock: '999', quantity: '999',
    });
    assert.equal(updated.status, 303);
    assert.equal((await Product.findById(saved._id)).quantity, quantity);
    assert.equal(await StockMovement.countDocuments({ product: saved._id }), 1);
  }
});

test('zero initial stock creates an empty product without an artificial stock movement', async () => {
  const response = await post(admin, '/products', {
    ...productFields(), name: 'Empty opening product', sku: 'OPEN-ZERO', initialStock: '0',
  }, '/products/new');
  assert.equal(response.status, 303);
  const saved = await Product.findOne({ sku: 'OPEN-ZERO' }).lean();
  assert.equal(saved.quantity, 0);
  assert.equal(await StockMovement.countDocuments({ product: saved._id }), 0);
});

test('invalid initial quantities never save products or stock movements', async () => {
  const productsBefore = await Product.countDocuments();
  const movementsBefore = await StockMovement.countDocuments();
  for (const [index, initialStock] of ['-1', '1.5', '1000001', 'many', '', ['1', '2']].entries()) {
    const response = await post(staff, '/products', {
      ...productFields(), sku: `OPEN-INVALID-${index}`, initialStock,
    }, '/products/new');
    assert.equal(response.status, 400);
    assert.match(response.text, /Initial stock/);
    assert.equal(await Product.countDocuments(), productsBefore);
    assert.equal(await StockMovement.countDocuments(), movementsBefore);
  }
  for (const opening of [{ initialStock: 1.5, user: adminUser }, { initialStock: 2 }]) {
    await assert.rejects(saveProduct(null, {
      ...productFields(), sku: 'OPEN-INVALID-SERVICE', costCentavos: 100,
    }, opening));
  }
  assert.equal(await Product.countDocuments(), productsBefore);
  assert.equal(await StockMovement.countDocuments(), movementsBefore);
});

test('a failed opening movement rolls back its product and reference changes', async (t) => {
  const categoryBefore = await Category.findById(category._id).lean();
  const supplierBefore = await Supplier.findById(supplier._id).lean();
  const movementsBefore = await StockMovement.countDocuments();
  const failure = t.mock.method(StockMovement, 'create', async () => {
    throw new Error('Simulated opening movement failure');
  });
  try {
    await assert.rejects(saveProduct(null, {
      ...productFields(), sku: 'OPEN-ROLLBACK', costCentavos: 100,
    }, { initialStock: 5, user: adminUser }), /Simulated opening movement failure/);
  } finally {
    failure.mock.restore();
  }
  assert.equal(await Product.findOne({ sku: 'OPEN-ROLLBACK' }), null);
  assert.equal(await StockMovement.countDocuments(), movementsBefore);
  assert.equal((await Category.findById(category._id)).revision, categoryBefore.revision);
  assert.equal((await Supplier.findById(supplier._id)).revision, supplierBefore.revision);
});

test('Admin can delete a stocked product while its searchable history remains readable', async () => {
  const saved = await saveProduct(null, {
    ...productFields(), name: 'Removed <b>mouse</b>', sku: 'DEL-STOCK', costCentavos: 400,
  }, { initialStock: 7, user: staffUser });
  const previousRequest = movementFields({
    product: String(saved._id), type: 'out', quantity: '1',
    reference: 'DEL-RETRY', reason: 'Movement before product deletion',
  });
  assert.equal((await post(staff, '/movements', previousRequest)).status, 303);
  const before = await StockMovement.findOne({ product: saved._id, type: 'in' }).lean();
  const page = await admin.get(`/products/${saved._id}`).expect(200);
  const deleteForm = page.text.match(new RegExp(`<form[^>]*action="/products/${saved._id}/delete"[^>]*>[\\s\\S]*?</form>`));
  assert.ok(deleteForm, 'Admin should have a Delete form for products with stock.');
  assert.match(deleteForm[0], /data-confirm=/);
  assert.doesNotMatch(deleteForm[0], /\bdisabled\b/);
  const staffPage = await staff.get(`/products/${saved._id}`).expect(200);
  assert.ok(!staffPage.text.includes(`action="/products/${saved._id}/delete"`));
  assert.equal((await post(staff, `/products/${saved._id}/delete`, {})).status, 403);
  const deleted = await post(admin, `/products/${saved._id}/delete`, {});
  assert.equal(deleted.status, 303);
  assert.equal(deleted.headers.location, '/products');
  assert.equal(await Product.findById(saved._id), null);
  await admin.get(`/products/${saved._id}`).expect(404);
  const history = await StockMovement.findById(before._id).populate('product').lean();
  assert.equal(history.product, null);
  assert.deepEqual(history.productSnapshot, { name: saved.name, sku: saved.sku, unit: saved.unit });
  assert.equal(history.quantity, before.quantity);
  assert.equal(history.balanceAfter, before.balanceAfter);
  assert.equal(String(history.performedBy), String(before.performedBy));
  assert.equal(history.createdAt.getTime(), before.createdAt.getTime());
  for (const query of ['DEL-STOCK', saved.name]) {
    const listing = await admin.get(`/movements?q=${encodeURIComponent(query)}`).expect(200);
    assert.ok(listing.text.includes('Removed &lt;b&gt;mouse&lt;/b&gt;'));
    assert.match(listing.text, /Deleted product/);
    assert.ok(!listing.text.includes(`href="/products/${saved._id}"`));
  }
  const dashboard = await admin.get('/dashboard').expect(200);
  assert.ok(dashboard.text.includes('Removed &lt;b&gt;mouse&lt;/b&gt;'));
  assert.ok(!dashboard.text.includes(`href="/products/${saved._id}"`));
  const movementCount = await StockMovement.countDocuments({ product: saved._id });
  assert.equal((await post(staff, '/movements', movementFields({ product: String(saved._id) }))).status, 404);
  assert.equal(await StockMovement.countDocuments({ product: saved._id }), movementCount);
  const retried = await post(staff, '/movements', previousRequest);
  assert.equal(retried.status, 303);
  assert.equal(retried.headers.location, `/movements?product=${saved._id}`);
  await staff.get(retried.headers.location).expect(200);
  assert.equal(await StockMovement.countDocuments({ product: saved._id }), movementCount);
  const recreated = await post(admin, '/products', {
    ...productFields(), name: 'Replacement mouse', sku: saved.sku, initialStock: '0',
  });
  assert.equal(recreated.status, 303, 'The deleted SKU can be reused for a new product.');
  assert.notEqual(String((await Product.findOne({ sku: saved.sku }))._id), String(saved._id));
  assert.equal((await StockMovement.findById(before._id)).productSnapshot.name, saved.name);
});

test('a zero-balance product with previous stock movements can also be deleted', async () => {
  const saved = await saveProduct(null, {
    ...productFields(), name: 'Removed empty product', sku: 'DEL-EMPTY', costCentavos: 100,
  }, { initialStock: 4, user: adminUser });
  await recordMovement({
    product: String(saved._id), type: 'out', quantity: 4,
    reference: 'Deletion test', reason: 'Issue the remaining test stock', requestId: crypto.randomUUID(),
  }, staffUser);
  assert.equal((await Product.findById(saved._id)).quantity, 0);
  assert.equal((await post(admin, `/products/${saved._id}/delete`, {})).status, 303);
  assert.equal(await Product.findById(saved._id), null);
  const history = await StockMovement.find({ product: saved._id }).lean();
  assert.equal(history.length, 2);
  assert.ok(history.every((row) => row.productSnapshot.sku === saved.sku));
});

test('failed product deletion rolls back history snapshots and retains the product', async (t) => {
  const saved = await saveProduct(null, {
    ...productFields(), name: 'Delete rollback product', sku: 'DEL-ROLLBACK', costCentavos: 100,
  }, { initialStock: 5, user: adminUser });
  const productBefore = await Product.findById(saved._id).lean();
  const historyBefore = await StockMovement.findOne({ product: saved._id }).lean();
  const failure = t.mock.method(Product, 'deleteOne', async () => {
    throw new Error('Simulated product deletion failure');
  });
  try {
    await assert.rejects(deleteProduct(saved._id), /Simulated product deletion failure/);
  } finally {
    failure.mock.restore();
  }
  const retained = await Product.findById(saved._id).lean();
  const history = await StockMovement.findById(historyBefore._id).lean();
  assert.equal(retained.quantity, productBefore.quantity);
  assert.equal(retained.revision, productBefore.revision);
  assert.deepEqual(history.productSnapshot, historyBefore.productSnapshot);
  assert.equal(history.quantity, historyBefore.quantity);
  assert.equal(history.balanceAfter, historyBefore.balanceAfter);
});

test('Mongoose schema validation rejects invalid records independent of HTML forms', async () => {
  await assert.rejects(
    Product.create({ ...productFields(), sku: 'BAD-001', costCentavos: -1, reorderLevel: 3 }),
    { name: 'ValidationError' }
  );
  await assert.rejects(Category.create({ name: 'A', nameKey: 'a' }), { name: 'ValidationError' });
  await assert.rejects(
    User.create({
      name: 'Invalid User',
      email: 'invalid@example.test',
      role: 'superadmin',
      passwordHash: 'test',
    }),
    { name: 'ValidationError' }
  );
});

test('case-equivalent product IDs safely retry a stock movement without increasing its balance twice', async () => {
  const saved = await saveProduct(null, {
    ...productFields(), name: 'Case insensitive movement product', sku: 'CASE-RETRY', costCentavos: 100,
  });
  const fields = movementFields({ product: String(saved._id).toUpperCase(), quantity: '3' });
  assert.equal((await post(staff, '/movements', fields)).status, 303);
  assert.equal((await post(staff, '/movements', fields)).status, 303);
  const retry = await recordMovement({ ...fields, quantity: 3 }, staffUser);
  assert.equal(retry.requestId, fields.requestId);
  assert.equal((await Product.findById(saved._id)).quantity, 3);
  assert.equal(await StockMovement.countDocuments({ product: saved._id }), 1);
  const changed = await post(staff, '/movements', { ...fields, quantity: '4' });
  assert.equal(changed.status, 409, 'A changed payload must still be rejected.');
  assert.equal((await Product.findById(saved._id)).quantity, 3);
});

test('movement schema rejects negative receipts and issues while allowing signed adjustments', async () => {
  const fields = {
    product: product._id,
    balanceAfter: 1,
    performedBy: adminUser._id,
    reason: 'Schema stock validation',
  };
  for (const type of ['in', 'out']) {
    await assert.rejects(
      StockMovement.create({ ...fields, type, quantity: -1, requestId: crypto.randomUUID() }),
      { name: 'ValidationError' }
    );
  }
  for (const quantity of [-1, 1]) {
    const adjustment = new StockMovement({ ...fields, type: 'adjustment', quantity, requestId: crypto.randomUUID() });
    await adjustment.validate();
  }
});

test('AES-256-GCM uses a fresh IV and rejects tampering and wrong keys', () => {
  const first = encrypt('Private fictional note', key);
  const second = encrypt('Private fictional note', key);
  assert.notEqual(first, second);
  const [version, iv, tag, ciphertext] = first.split(':');
  assert.equal(version, 'v1');
  assert.equal(iv.length, 24);
  assert.equal(tag.length, 32);
  assert.equal(decrypt(first, key), 'Private fictional note');
  const changed = `${ciphertext.slice(0, -2)}${ciphertext.endsWith('00') ? '01' : '00'}`;
  assert.throws(() => decrypt([version, iv, tag, changed].join(':'), key));
  assert.throws(() => decrypt(first, crypto.randomBytes(32).toString('hex')));
});

test('invalid account statuses cannot deactivate a user or change their role', async () => {
  for (const active of [undefined, 'banana', ['true', 'false']]) {
    const response = await post(admin, `/users/${staffUser._id}/edit`, {
      name: 'Test Staff',
      email: 'staff@test.example',
      role: 'admin',
      ...(active === undefined ? {} : { active }),
    });
    assert.equal(response.status, 400);
    assert.match(response.text, /Choose a valid account status/);
    const unchanged = await User.findById(staffUser._id).lean();
    assert.equal(unchanged.active, true);
    assert.equal(unchanged.role, 'staff');
    await staff.get('/dashboard').expect(200);
  }
});

test('account creation hashes passwords, role changes apply immediately and inactive users lose access', async () => {
  const created = await post(admin, '/users', {
    name: 'New Member',
    email: 'new@team.example',
    password: 'NewMember123',
    role: 'staff',
    active: 'true',
  });
  assert.equal(created.status, 303);
  const account = await User.findOne({ email: 'new@team.example' }).select('+passwordHash');
  assert.equal(await bcrypt.compare('NewMember123', account.passwordHash), true);
  for (const id of [String(adminUser._id), String(adminUser._id).toUpperCase()]) {
    const response = await post(admin, `/users/${id}/edit`, {
      name: 'Test Admin',
      email: 'admin@test.example',
      role: 'staff',
      active: 'false',
    });
    assert.equal(response.status, 400);
    assert.match(response.text, /cannot deactivate or demote your own administrator account/);
    const unchanged = await User.findById(adminUser._id).lean();
    assert.equal(unchanged.role, 'admin');
    assert.equal(unchanged.active, true);
  }
  assert.equal(
    (
      await post(admin, `/users/${staffUser._id}/edit`, {
        name: 'Test Staff',
        email: 'staff@test.example',
        role: 'admin',
        active: 'true',
      })
    ).status,
    303
  );
  await staff.get('/users').expect(200);
  assert.equal(
    (
      await post(admin, `/users/${staffUser._id}/edit`, {
        name: 'Test Staff',
        email: 'staff@test.example',
        role: 'staff',
        active: 'false',
      })
    ).status,
    303
  );
  await staff.get('/dashboard').expect(302).expect('Location', '/login');
});

test('production cookies are secure and dynamic responses are never cached', async () => {
  const production = createApp({
    nodeEnv: 'production',
    production: true,
    sessionSecret: crypto.randomBytes(48).toString('hex'),
    encryptionKey: key,
  });
  const page = await request(production)
    .get('/login')
    .set('X-Forwarded-Proto', 'https')
    .expect(200);
  assert.match(page.headers['set-cookie'][0], /; Secure/);
  assert.match(page.headers['cache-control'], /no-store/);
  assert.ok(!page.text.includes('data-demo-email'));
});

test('logout destroys the persisted session and clears its cookie', async () => {
  const response = await post(admin, '/logout', {});
  assert.equal(response.status, 303);
  assert.match(response.headers['set-cookie'][0], /inventra\.sid=;/);
  await admin.get('/dashboard').expect(302).expect('Location', '/login');
});

test('Vercel handler initializes once and serves the same EJS app across warm invocations', async () => {
  process.env.MONGODB_URI = replica.getUri('inventra_test');
  process.env.SESSION_SECRET = crypto.randomBytes(48).toString('hex');
  process.env.ENCRYPTION_KEY = key;
  process.env.NODE_ENV = 'test';
  const { initialize } = require('../services/runtime');
  const first = await initialize();
  assert.equal(first, await initialize());
  const handler = require('../api');
  const response = await request(handler).get('/login').expect(200);
  assert.ok(response.text.includes('Inventra'));
  await request(handler).get('/health').expect(200).expect({ status: 'ok' });
});

test('CLI startup reports an occupied port and closes MongoDB without a session-store race', async (t) => {
  const occupied = net.createServer();
  occupied.listen(0, '127.0.0.1');
  await once(occupied, 'listening');
  t.after(() => new Promise((resolve) => occupied.close(resolve)));
  const port = occupied.address().port;
  const result = await new Promise((resolve) => {
    execFile(
      process.execPath,
      [path.join(__dirname, '..', 'server.js')],
      {
        cwd: path.join(__dirname, '..'),
        env: {
          ...process.env,
          PORT: String(port),
          MONGODB_URI: replica.getUri('inventra_test'),
          SESSION_SECRET: crypto.randomBytes(48).toString('hex'),
          ENCRYPTION_KEY: key,
          NODE_ENV: 'test',
        },
        timeout: 15000,
      },
      (error, stdout, stderr) => resolve({ code: error?.code || 0, stdout, stderr })
    );
  });
  assert.equal(result.code, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal(
    result.stderr.trim(),
    `Startup failed: Port ${port} is already in use. Stop the running server or change PORT in .env.`
  );
});
