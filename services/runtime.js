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
      const app = createApp(config);
      await app.locals.sessionStore.collectionP;
      return app;
    })().catch((error) => {
      ready = undefined;
      throw error;
    });
  return ready;
}
module.exports = { initialize };
