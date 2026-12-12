const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const { initializeFragranceCatalog } = require('../services/fragranceCatalog');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');

async function seed(config) {
  if (config.production)
    throw new Error(
      'Local initialization is disabled in production. Use npm run create-admin instead.'
    );
  const existing = await Promise.all(
    [User, Product, Category, Supplier, StockMovement].map((Model) => Model.exists({}))
  );
  if (existing.some(Boolean)) {
    console.log(
      'Database already contains records. Existing data was preserved; initialization was skipped.'
    );
    return;
  }
  await User.create([
    {
      name: 'Administrator',
      email: 'admin@inventra.com',
      role: 'admin',
      passwordHash: await bcrypt.hash('Admin@12345', 12),
    },
    {
      name: 'Staff Member',
      email: 'staff@inventra.com',
      role: 'staff',
      passwordHash: await bcrypt.hash('Staff@12345', 12),
    },
  ]);
  const result = await initializeFragranceCatalog(config);
  console.log(
    `Local workspace ready: ${result.created} fragrances. No opening stock or delivery history was generated.`
  );
  console.log(
    'Local access: admin@inventra.com / Admin@12345; staff@inventra.com / Staff@12345.'
  );
}
async function main() {
  const config = getConfig();
  await connectDatabase(config.mongoUri);
  try {
    await initializeModels();
    await seed(config);
  } finally {
    await mongoose.disconnect();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(`Initialization failed: ${error.message}`);
    process.exitCode = 1;
  });
module.exports = { seed };
