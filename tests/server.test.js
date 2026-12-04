const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const net = require('node:net');
const express = require('express');
const mongoose = require('mongoose');
const runtime = require('../services/runtime');

function loadStart(t, app) {
  t.mock.method(runtime, 'initialize', async () => app);
  const modulePath = require.resolve('../server');
  delete require.cache[modulePath];
  t.after(() => delete require.cache[modulePath]);
  return require('../server').start;
}

test('startup rejects an occupied port and releases its database connection', async (t) => {
  const occupied = net.createServer();
  occupied.listen(0, '127.0.0.1');
  await once(occupied, 'listening');
  t.after(() => new Promise((resolve) => occupied.close(resolve)));
  const port = occupied.address().port;
  const app = express();
  app.locals.config = { port };
  const start = loadStart(t, app);
  const disconnect = t.mock.method(mongoose, 'disconnect', async () => {});
  const log = t.mock.method(console, 'log', () => {});
  const signals = ['SIGINT', 'SIGTERM'];
  const previousListeners = signals.map((signal) => process.listeners(signal));

  await assert.rejects(start(), (error) => {
    assert.equal(error.code, 'EADDRINUSE');
    assert.match(error.message, new RegExp(`Port ${port} is already in use`));
    assert.match(error.message, /change PORT in \.env/);
    return true;
  });
  assert.equal(disconnect.mock.callCount(), 1);
  assert.equal(log.mock.callCount(), 0, 'A failed start must not log a ready URL.');
  for (const [index, signal] of signals.entries())
    assert.deepEqual(process.listeners(signal), previousListeners[index]);
});

test('startup resolves only after the server is ready to handle HTTP requests', async (t) => {
  const app = express();
  app.locals.config = { port: 0 };
  app.get('/ready', (req, res) => res.send('ready'));
  const start = loadStart(t, app);
  const disconnect = t.mock.method(mongoose, 'disconnect', async () => {});
  const log = t.mock.method(console, 'log', () => {});
  const signals = ['SIGINT', 'SIGTERM'];
  const previousListeners = signals.map((signal) => process.listeners(signal));
  t.after(() => {
    for (const [index, signal] of signals.entries())
      for (const listener of process.listeners(signal))
        if (!previousListeners[index].includes(listener)) process.removeListener(signal, listener);
  });

  const server = await start();
  t.after(() => new Promise((resolve) => server.close(resolve)));
  assert.equal(server.listening, true);
  const port = server.address().port;
  assert.ok(port > 0);
  const response = await fetch(`http://127.0.0.1:${port}/ready`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ready');
  assert.deepEqual(log.mock.calls[0].arguments, [
    `Inventra is running at http://localhost:${port}`,
  ]);
  assert.equal(disconnect.mock.callCount(), 0);
});
