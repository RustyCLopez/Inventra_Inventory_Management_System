const mongoose = require('mongoose');
const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels, bootstrapAdministrator } = require('../services/bootstrap');
const User = require('../models/User');
async function main() {
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD)
    throw new Error(
      'Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in your ignored .env or hosting environment first.'
    );
  await connectDatabase(getConfig().mongoUri);
  await initializeModels();
  try {
    if (await User.exists({}))
      throw new Error('Accounts already exist. Use the administrator Team & access page.');
    await bootstrapAdministrator();
  } finally {
    await mongoose.disconnect();
  }
}
main().catch((error) => {
  console.error(`Administrator setup failed: ${error.message}`);
  process.exitCode = 1;
});
