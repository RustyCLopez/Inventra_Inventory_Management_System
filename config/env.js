const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

function getConfig(overrides = {}) {
  const config = {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 3000),
    mongoUri: process.env.MONGODB_URI,
    sessionSecret: process.env.SESSION_SECRET,
    encryptionKey: process.env.ENCRYPTION_KEY,
    showDemoAccounts: process.env.SHOW_DEMO_ACCOUNTS === 'true',
    ...overrides,
  };
  if (!config.mongoUri)
    throw new Error('MONGODB_URI is required. Use npm run demo or configure .env.');
  if (!config.sessionSecret || config.sessionSecret.length < 32)
    throw new Error('SESSION_SECRET must contain at least 32 characters. Run npm run setup.');
  if (!/^[a-f\d]{64}$/i.test(config.encryptionKey || ''))
    throw new Error('ENCRYPTION_KEY must be 64 hexadecimal characters. Run npm run setup.');
  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535)
    throw new Error('PORT must be between 0 and 65535.');
  config.production = config.nodeEnv === 'production';
  return config;
}
module.exports = { getConfig };
