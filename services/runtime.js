const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels, bootstrapAdministrator } = require('./bootstrap');
const { createApp } = require('../app');
let ready;
function initialize() {
  if (!ready)
    ready = (async () => {
      const config = getConfig();
      await connectDatabase(config.mongoUri);
      await initializeModels();
      await bootstrapAdministrator();
      return createApp(config);
    })().catch((error) => {
      ready = undefined;
      throw error;
    });
  return ready;
}
module.exports = { initialize };
