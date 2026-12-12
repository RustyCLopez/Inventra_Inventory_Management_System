const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
require('./setup')();
require('../config/env');
async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('The local database runner must not run in production.');
  const dbPath = path.join(__dirname, '..', '.data', 'mongodb');
  const downloadDir = path.join(__dirname, '..', '.cache', 'mongodb-binaries');
  fs.mkdirSync(dbPath, { recursive: true });
  fs.mkdirSync(downloadDir, { recursive: true });
  const replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.24', downloadDir },
    instanceOpts: [{ dbPath }],
    replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
  });
  const env = {
    ...process.env,
    MONGODB_URI: replica.getUri('inventra_demo'),
    NODE_ENV: 'development',
  };
  const seeder = spawn(process.execPath, [path.join(__dirname, 'seed.js')], {
    env,
    stdio: 'inherit',
  });
  const seeded = await new Promise((resolve) => seeder.once('exit', resolve));
  if (seeded !== 0) {
    await replica.stop({ doCleanup: false });
    throw new Error('Local initialization failed.');
  }
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env,
    stdio: 'inherit',
  });
  console.log('Local workspace running. Data is saved in .data/mongodb. Press Ctrl+C to stop.');
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    if (server.exitCode === null) server.kill();
    await replica.stop({ doCleanup: false });
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.once('exit', async (code) => {
    await stop();
    process.exitCode = code || 0;
  });
}
main().catch((error) => {
  console.error(`Local workspace failed: ${error.message}`);
  process.exitCode = 1;
});
