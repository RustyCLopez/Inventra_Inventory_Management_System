const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const { initializeFragranceCatalog } = require('../services/fragranceCatalog');
const { SAMPLE_FRAGRANCES } = require('../config/fragrances');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { recordMovement } = require('../services/inventory');

async function seed(config) {
  if (config.production)
    throw new Error('Demo seeding is disabled in production. Use npm run create-admin instead.');
  if (
    (await User.exists({})) ||
    (await Product.exists({})) ||
    (await Category.exists({})) ||
    (await Supplier.exists({})) ||
    (await StockMovement.exists({}))
  ) {
    console.log(
      'Database already contains records. Existing data was preserved; demo seeding was skipped.'
    );
    return;
  }
  const [admin, staff] = await User.create([
    {
      name: 'Alex Reyes',
      email: 'admin@inventra.com',
      role: 'admin',
      passwordHash: await bcrypt.hash('Admin@12345', 12),
    },
    {
      name: 'Jamie Santos',
      email: 'staff@inventra.com',
      role: 'staff',
      passwordHash: await bcrypt.hash('Staff@12345', 12),
    },
  ]);
  const { products } = await initializeFragranceCatalog(config);
  for (const [index, product] of products.entries()) {
    const opening = SAMPLE_FRAGRANCES.find((sample) => sample.sku === product.sku).initialStock;
    if (opening === 0) continue;
    const receipt = await recordMovement(
      {
        product: String(product._id),
        type: 'in',
        quantity: opening + 3,
        reference: `DEMO-RECEIPT-${index + 1}`,
        reason: 'Fictional perfume delivery for the local classroom demo.',
        requestId: crypto.randomUUID(),
      },
      admin
    );
    await StockMovement.updateOne(
      { _id: receipt._id },
      {
        $set: { createdAt: new Date(Date.now() - (6 - (index % 3)) * 86400000 - 3600000) },
      },
      { timestamps: false }
    );
    const issue = await recordMovement(
      {
        product: String(product._id),
        type: 'out',
        quantity: 3,
        reference: `DEMO-ISSUE-${index + 1}`,
        reason: 'Fictional perfume order for the local classroom demo.',
        requestId: crypto.randomUUID(),
      },
      staff
    );
    await StockMovement.updateOne(
      { _id: issue._id },
      {
        $set: { createdAt: new Date(Date.now() - (index % 4) * 86400000) },
      },
      { timestamps: false }
    );
  }
  console.log(
    'Fictional perfume demo created. Admin: admin@inventra.com / Admin@12345. Staff: staff@inventra.com / Staff@12345.'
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
    console.error(`Seed failed: ${error.message}`);
    process.exitCode = 1;
  });
module.exports = { seed };
