const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const { initializeFragranceCatalog } = require('../services/fragranceCatalog');
const { saveProduct, recordMovement } = require('../services/inventory');
const { seed } = require('../scripts/seed');
const { encrypt, decrypt } = require('../utils/encryption');
const dashboard = require('../controllers/dashboardController');
const { FRAGRANCE_CATEGORIES, SAMPLE_FRAGRANCES, fragranceFilter } = require('../config/fragrances');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');

const databaseName = 'inventra_fragrance_catalog_test';
const config = { production: false, encryptionKey: crypto.randomBytes(32).toString('hex') };
let replica;

before(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: {
      version: '7.0.24',
      downloadDir: path.join(__dirname, '..', '.cache', 'mongodb-binaries'),
    },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await connectDatabase(replica.getUri(databaseName));
  await initializeModels();
}, { timeout: 300000 });

beforeEach(async () => {
  assert.equal(mongoose.connection.name, databaseName, 'Cleanup is limited to the isolated catalog test database.');
  await Promise.all([User, Category, Supplier, Product, StockMovement].map((Model) => Model.deleteMany({})));
});

after(async () => {
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

async function legacyInventory(quantity = 7) {
  const user = await User.create({
    name: 'Preserved Administrator', email: 'preserved@test.example', role: 'admin',
    passwordHash: await bcrypt.hash('PreservedAdmin123', 12),
  });
  const category = await Category.create({ name: 'Preserved hardware', nameKey: 'preserved hardware' });
  const supplier = await Supplier.create({ name: 'Preserved supplier', nameKey: 'preserved supplier' });
  const product = await saveProduct(null, {
    name: 'Preserved legacy keyboard', sku: 'PRESERVED-KEYBOARD',
    category: category._id, supplier: supplier._id, unit: 'pcs', costCentavos: 12300,
    reorderLevel: 2, description: 'An unrelated existing record that must survive the fragrance import.',
  }, { initialStock: quantity, user });
  return { user, product };
}

test('catalog import adds zero-stock fragrances once and preserves customized products, supplier notes, users and legacy history', async () => {
  const legacy = await legacyInventory();
  const legacyBefore = await Product.findById(legacy.product._id).lean();
  const usersBefore = await User.find().select('+passwordHash').lean();
  const historyBefore = await StockMovement.find({ product: legacy.product._id }).lean();
  const imported = await initializeFragranceCatalog(config);
  assert.equal(imported.created, 9);
  assert.equal(imported.skipped, 0);
  assert.equal(imported.categories.length, 3);
  assert.equal(imported.suppliers.length, 3);
  assert.equal(imported.products.length, 9);
  assert.ok(imported.products.every((product) => product.quantity === 0 && product.unit === 'bottle'));
  assert.equal(await Product.countDocuments(fragranceFilter()), 9);
  assert.equal(await Product.countDocuments(), 10);
  assert.equal(await Category.countDocuments(), 4);
  assert.equal(await Supplier.countDocuments(), 4);
  assert.equal(await StockMovement.countDocuments(), historyBefore.length, 'An existing-data import must not invent stock movements.');

  const customized = imported.products[0];
  await Product.updateOne({ _id: customized._id }, {
    $set: { name: 'My customized fragrance', sellingPriceCentavos: 432100 },
  });
  await recordMovement({
    product: String(customized._id), type: 'in', quantity: 5, requestId: crypto.randomUUID(),
    reason: 'A legitimate receipt entered after catalog import.', reference: 'PRESERVE-RECEIPT',
  }, legacy.user);
  const privateNote = encrypt('Customized private supplier terms.', config.encryptionKey);
  await Supplier.updateOne({ _id: imported.suppliers[0]._id }, {
    $set: { privateNotesEncrypted: privateNote, address: 'Customized supplier address' },
  });
  const customizedBefore = await Product.findById(customized._id).lean();
  const movementCount = await StockMovement.countDocuments();
  const again = await initializeFragranceCatalog(config);
  assert.equal(again.created, 0);
  assert.equal(again.skipped, 9);
  assert.equal(await Product.countDocuments(), 10);
  assert.equal(await Category.countDocuments(), 4);
  assert.equal(await Supplier.countDocuments(), 4);
  assert.equal(await StockMovement.countDocuments(), movementCount);
  assert.deepEqual(await Product.findById(customized._id).lean(), customizedBefore);
  const retainedSupplier = await Supplier.findById(imported.suppliers[0]._id).select('+privateNotesEncrypted').lean();
  assert.equal(retainedSupplier.privateNotesEncrypted, privateNote);
  assert.equal(retainedSupplier.address, 'Customized supplier address');
  assert.deepEqual(await Product.findById(legacy.product._id).lean(), legacyBefore);
  assert.deepEqual(await StockMovement.find({ product: legacy.product._id }).lean(), historyBefore);
  assert.deepEqual(await User.find().select('+passwordHash').lean(), usersBefore);
});

test('a fresh demo seeds usable bcrypt accounts, encrypted supplier notes and fragrance balances matching their movements; production seeding is blocked', async (t) => {
  t.mock.method(console, 'log', () => {});
  await assert.rejects(seed({ ...config, production: true }), /disabled in production/);
  assert.equal(await User.countDocuments(), 0);
  assert.equal(await Product.countDocuments(), 0);
  await seed(config);
  const users = await User.find().select('+passwordHash').sort({ email: 1 }).lean();
  assert.equal(users.length, 2);
  for (const [email, password, role] of [
    ['admin@inventra.com', 'Admin@12345', 'admin'],
    ['staff@inventra.com', 'Staff@12345', 'staff'],
  ]) {
    const account = users.find((user) => user.email === email);
    assert.equal(account.role, role);
    assert.match(account.passwordHash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare(password, account.passwordHash), true);
  }
  assert.equal(await Product.countDocuments(fragranceFilter()), 9);
  assert.equal(await Category.countDocuments(), 3);
  const suppliers = await Supplier.find().select('+privateNotesEncrypted').lean();
  assert.equal(suppliers.length, 3);
  for (const supplier of suppliers) {
    assert.match(supplier.privateNotesEncrypted, /^v1:/);
    assert.ok(!supplier.privateNotesEncrypted.includes('Fictional classroom'));
    assert.match(decrypt(supplier.privateNotesEncrypted, config.encryptionKey), /Fictional classroom supplier/);
  }
  for (const sample of SAMPLE_FRAGRANCES) {
    const product = await Product.findOne({ sku: sample.sku }).lean();
    assert.equal(product.quantity, sample.initialStock);
    assert.equal(product.sellingPriceCentavos, sample.sellingPriceCentavos);
    const movements = await StockMovement.find({ product: product._id }).lean();
    if (!sample.initialStock) {
      assert.equal(movements.length, 0, 'An empty fragrance should not have artificial movements.');
      continue;
    }
    assert.equal(movements.length, 2);
    const receipt = movements.find((movement) => movement.type === 'in');
    const issue = movements.find((movement) => movement.type === 'out');
    assert.equal(receipt.quantity, sample.initialStock + 3);
    assert.equal(receipt.balanceAfter, sample.initialStock + 3);
    assert.equal(issue.quantity, 3);
    assert.equal(issue.balanceAfter, sample.initialStock);
    assert.equal(receipt.quantity - issue.quantity, product.quantity);
    assert.equal(String(receipt.performedBy), String(users.find((user) => user.role === 'admin')._id));
    assert.equal(String(issue.performedBy), String(users.find((user) => user.role === 'staff')._id));
  }
  const productsBefore = await Product.find().sort({ sku: 1 }).lean();
  const movementsBefore = await StockMovement.find().sort({ _id: 1 }).lean();
  await seed(config);
  assert.deepEqual(await Product.find().sort({ sku: 1 }).lean(), productsBefore);
  assert.deepEqual(await StockMovement.find().sort({ _id: 1 }).lean(), movementsBefore);
  assert.deepEqual(await User.find().select('+passwordHash').sort({ email: 1 }).lean(), users);
});

test('the fragrance dashboard counts complete profiles, bottles and the three category groups without legacy stock', async () => {
  const legacy = await legacyInventory(500);
  const imported = await initializeFragranceCatalog(config);
  await recordMovement({
    product: String(imported.products[0]._id), type: 'in', quantity: 4,
    requestId: crypto.randomUUID(), reason: 'Test designer fragrance stock.', reference: '',
  }, legacy.user);
  await recordMovement({
    product: String(imported.products[4]._id), type: 'in', quantity: 5,
    requestId: crypto.randomUUID(), reason: 'Test Middle Eastern fragrance stock.', reference: '',
  }, legacy.user);
  let rendered;
  await dashboard.index({}, { render(view, data) { rendered = { view, data }; } });
  assert.equal(rendered.view, 'dashboard');
  assert.equal(rendered.data.stats.products, 9);
  assert.equal(rendered.data.stats.units, 9);
  assert.equal(rendered.data.fragranceStats.profiles, 9);
  assert.equal(rendered.data.fragranceStats.bottles, 9);
  assert.equal(rendered.data.fragranceStats.legacyProducts, 1);
  assert.equal(rendered.data.stats.value, 4 * SAMPLE_FRAGRANCES[0].costCentavos + 5 * SAMPLE_FRAGRANCES[4].costCentavos);
  assert.equal(rendered.data.fragranceStats.retailValue, 4 * SAMPLE_FRAGRANCES[0].sellingPriceCentavos + 5 * SAMPLE_FRAGRANCES[4].sellingPriceCentavos);
  assert.equal(rendered.data.categories, 3);
  assert.equal(rendered.data.suppliers, 3);
  assert.deepEqual(rendered.data.fragranceMix.map(({ name, count, units }) => ({ name, count, units })), [
    { name: FRAGRANCE_CATEGORIES[0], count: 3, units: 4 },
    { name: FRAGRANCE_CATEGORIES[1], count: 3, units: 5 },
    { name: FRAGRANCE_CATEGORIES[2], count: 3, units: 0 },
  ]);
  assert.ok(rendered.data.lowStock.every((product) => product.sku !== legacy.product.sku));
});
