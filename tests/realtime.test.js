const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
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
const { encrypt } = require('../utils/encryption');

let replica, firstApp, secondApp, firstClient, secondClient, admin, category, supplier, product;
const encryptionKey = crypto.randomBytes(32).toString('hex');
const privateNote = 'Private supplier note must not appear in synchronization responses';
const loginPassword = 'RealtimeTest123';

function tokenFrom(response) {
  const token = response.text.match(/name="_csrf" value="([a-f\d]{64})"/);
  assert.ok(token, 'The rendered form must include its CSRF token.');
  return token[1];
}

async function revision(client = firstClient) {
  const response = await client.get('/api/sync').expect(200).expect('Content-Type', /json/);
  assert.match(response.body.revision, /^[a-f\d]{64}$/);
  return response.body.revision;
}

before(async () => {
  replica = await MongoMemoryReplSet.create({
    binary: {
      version: '7.0.24',
      downloadDir: path.join(__dirname, '..', '.cache', 'mongodb-binaries'),
    },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await connectDatabase(replica.getUri('inventra_realtime_test'));
  await initializeModels();
  admin = await User.create({
    name: 'Realtime Administrator',
    email: 'realtime@test.example',
    role: 'admin',
    passwordHash: await bcrypt.hash(loginPassword, 12),
  });
  category = await Category.create({ name: 'Realtime category', nameKey: 'realtime category' });
  supplier = await Supplier.create({
    name: 'Realtime supplier',
    nameKey: 'realtime supplier',
    privateNotesEncrypted: encrypt(privateNote, encryptionKey),
  });
  product = await Product.create({
    name: 'Realtime product', sku: 'LIVE-BASE', category: category._id,
    supplier: supplier._id, costCentavos: 100, unit: 'pcs',
  });
  const config = {
    nodeEnv: 'test', production: false,
    sessionSecret: crypto.randomBytes(48).toString('hex'), encryptionKey,
  };
  firstApp = createApp(config);
  secondApp = createApp(config);
  firstClient = request.agent(firstApp);
  secondClient = request.agent(secondApp);
  for (const client of [firstClient, secondClient]) {
    const login = await client.get('/login').expect(200);
    await client.post('/login').type('form').send({
      _csrf: tokenFrom(login), email: admin.email, password: loginPassword,
    }).expect(303);
  }
}, { timeout: 300000 });

after(async () => {
  if (firstApp) await firstApp.locals.sessionStore.close();
  if (secondApp) await secondApp.locals.sessionStore.close();
  await mongoose.disconnect();
  if (replica) await replica.stop();
});

test('live updates require a valid session and return safe, uncached JSON', async () => {
  const anonymous = await request(firstApp).get('/api/sync')
    .expect(401).expect('Content-Type', /json/);
  assert.deepEqual(Object.keys(anonymous.body), ['message']);
  assert.match(anonymous.body.message, /Sign in/);
  assert.equal(anonymous.headers.location, undefined);

  const response = await firstClient.get('/api/sync')
    .expect(200).expect('Content-Type', /json/);
  assert.deepEqual(Object.keys(response.body).sort(), ['pollIntervalMs', 'revision', 'user']);
  assert.deepEqual(response.body.user, {
    id: String(admin._id), name: admin.name, role: 'admin',
  });
  assert.equal(response.body.pollIntervalMs, 8000);
  assert.match(response.headers['cache-control'], /no-store/);
  assert.doesNotMatch(response.text, /passwordHash|privateNotesEncrypted|sessionSecret|csrfToken/);
  for (const secret of [loginPassword, privateNote, encryptionKey, admin.email])
    assert.ok(!response.text.includes(secret));
  const dashboard = await firstClient.get('/dashboard').expect(200);
  const initialRevision = dashboard.text.match(/<meta name="inventra-revision" content="([a-f\d]{64})"/);
  assert.ok(initialRevision, 'The initial page must include its database revision before polling.');
  assert.equal(initialRevision[1], response.body.revision);
  assert.match(dashboard.text, /data-live-status/);
  assert.ok(dashboard.text.includes(`data-user-id="${admin._id}"`));
});

test('independent application instances agree on a stable revision of the shared database', async () => {
  const [first, second] = await Promise.all([revision(firstClient), revision(secondClient)]);
  assert.equal(first, second);
  assert.equal(await revision(firstClient), first);
  assert.equal(await revision(secondClient), first);
});

test('every synchronized collection changes revision on creation, edits without timestamps, and deletion', async () => {
  const cases = [
    [Category, { name: 'Live new category', nameKey: 'live new category' }, { description: 'Edited category' }],
    [Supplier, { name: 'Live new supplier', nameKey: 'live new supplier' }, { phone: '09123456789' }],
    [Product, {
      name: 'Live new product', sku: 'LIVE-CHANGES', category: category._id,
      supplier: supplier._id, costCentavos: 500, unit: 'pcs',
    }, { quantity: 8 }],
    [StockMovement, {
      product: product._id, performedBy: admin._id, type: 'in', quantity: 1,
      balanceAfter: 1, reason: 'Live movement', requestId: crypto.randomUUID(),
    }, { reference: 'Edited movement reference' }],
    [User, {
      name: 'Live new user', email: 'live-new@test.example', role: 'staff',
      passwordHash: await bcrypt.hash('NewRealtime123', 12),
    }, { active: false }],
  ];
  let previous = await revision();
  for (const [Model, data, changes] of cases) {
    const record = await Model.create(data);
    let changed = await revision(secondClient);
    assert.notEqual(changed, previous, `${Model.modelName} creation must reach another instance.`);
    assert.equal(await revision(firstClient), changed);
    previous = changed;
    await Model.updateOne({ _id: record._id }, { $set: changes }, { timestamps: false });
    const updated = await Model.findById(record._id).lean();
    assert.equal(updated.updatedAt.getTime(), record.updatedAt.getTime());
    changed = await revision(firstClient);
    assert.notEqual(changed, previous, `${Model.modelName} edits must be detected without relying on timestamps.`);
    assert.equal(await revision(secondClient), changed);
    previous = changed;
    await Model.deleteOne({ _id: record._id });
    changed = await revision(secondClient);
    assert.notEqual(changed, previous, `${Model.modelName} deletion must reach another instance.`);
    previous = changed;
  }
});

test('background polling and refreshed page requests preserve the next visible CRUD notification', async () => {
  const source = await firstClient.get('/categories/new').expect(200);
  await firstClient.post('/categories').type('form').send({
    _csrf: tokenFrom(source), name: 'Notification category', description: 'Flash preservation check',
  }).expect(303);
  await firstClient.get('/api/sync').expect(200);
  const background = await firstClient.get('/categories').set('X-Inventra-Live', '1').expect(200);
  assert.doesNotMatch(background.text, /Category created\./);
  await firstClient.get('/api/sync').expect(200);
  const visible = await firstClient.get('/categories').expect(200);
  assert.match(visible.text, /Category created\./);
  const consumed = await firstClient.get('/categories').expect(200);
  assert.doesNotMatch(consumed.text, /Category created\./);
});

test('the next poll reflects changed roles and rejects a deactivated session immediately', async () => {
  const previous = await revision();
  try {
    await User.updateOne({ _id: admin._id }, { $set: { name: 'Renamed Realtime Staff', role: 'staff' } });
    const changed = await secondClient.get('/api/sync').expect(200);
    assert.equal(changed.body.user.role, 'staff');
    assert.equal(changed.body.user.name, 'Renamed Realtime Staff');
    assert.notEqual(changed.body.revision, previous);
    await secondClient.get('/users').expect(403);
    await User.updateOne({ _id: admin._id }, { $set: { active: false } });
    await secondClient.get('/api/sync').expect(401).expect('Content-Type', /json/);
    await firstClient.get('/api/sync').expect(401).expect('Content-Type', /json/);
  } finally {
    await User.updateOne({ _id: admin._id }, {
      $set: { name: admin.name, role: 'admin', active: true },
    });
    for (const client of [firstClient, secondClient]) {
      const login = await client.get('/login').expect(200);
      await client.post('/login').type('form').send({
        _csrf: tokenFrom(login), email: admin.email, password: loginPassword,
      }).expect(303);
    }
  }
});

test('a failed live query returns safe JSON and the next poll can recover', async (t) => {
  const failure = t.mock.method(Product, 'find', () => {
    throw new Error('Internal private database connection details');
  });
  const logging = t.mock.method(console, 'error', () => {});
  try {
    const response = await firstClient.get('/api/sync').expect(500).expect('Content-Type', /json/);
    assert.deepEqual(response.body, { message: 'Updates are temporarily unavailable. Please try again.' });
    assert.doesNotMatch(response.text, /Internal private|database connection|stack/);
  } finally {
    failure.mock.restore();
    logging.mock.restore();
  }
  await revision();
});
