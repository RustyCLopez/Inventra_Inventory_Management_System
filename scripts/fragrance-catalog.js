const mongoose = require('mongoose');
const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const { initializeFragranceCatalog } = require('../services/fragranceCatalog');
const Product = require('../models/Product');
const User = require('../models/User');

async function main() {
  const config = getConfig();
  await connectDatabase(config.mongoUri);
  try {
    await initializeModels();
    if (
      (config.production || (await Product.exists({})) || (await User.exists({}))) &&
      !process.argv.includes('--allow-existing')
    ) {
      throw new Error(
        'Use --allow-existing to add the perfume catalog alongside an existing database. Existing stock and accounts will be preserved.'
      );
    }
    const result = await initializeFragranceCatalog(config);
    console.log(
      `Perfume catalog ready: ${result.created} fragrances added, ${result.skipped} existing SKUs preserved. Added products start at zero stock with pricing pending.`
    );
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module)
  main().catch((error) => {
    console.error(
      'Perfume catalog setup failed:',
      error.name,
      error.code || 'configuration/database'
    );
    if (error.message.startsWith('Use --allow-existing')) console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { main };
