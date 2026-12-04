const crypto = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { getConfig } = require('../config/env');
const { connectDatabase } = require('../config/database');
const { initializeModels } = require('../services/bootstrap');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { encrypt } = require('../utils/encryption');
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
      email: 'admin@inventra.test',
      role: 'admin',
      passwordHash: await bcrypt.hash('Admin@12345', 12),
    },
    {
      name: 'Jamie Santos',
      email: 'staff@inventra.test',
      role: 'staff',
      passwordHash: await bcrypt.hash('Staff@12345', 12),
    },
  ]);
  const categories = await Category.create([
    {
      name: 'Electronics',
      nameKey: 'electronics',
      description: 'Computer peripherals and everyday tech essentials.',
    },
    {
      name: 'Office supplies',
      nameKey: 'office supplies',
      description: 'Paper, stationery, and desk essentials.',
    },
    { name: 'Furniture', nameKey: 'furniture', description: 'Workspace furniture and storage.' },
    {
      name: 'Accessories',
      nameKey: 'accessories',
      description: 'Everyday carry and workspace accessories.',
    },
  ]);
  const suppliers = await Supplier.create([
    {
      name: 'Northline Trading',
      nameKey: 'northline trading',
      contactPerson: 'Mika Cruz',
      email: 'orders@northline.example',
      phone: 'DEMO-001',
      address: 'Fictional Business Park, Manila',
      privateNotesEncrypted: encrypt(
        'Fictional account: DEMO-1001. Payment terms: net 30. No real financial data.',
        config.encryptionKey
      ),
    },
    {
      name: 'Paper & Co.',
      nameKey: 'paper & co.',
      contactPerson: 'Carlo Lim',
      email: 'hello@paperco.example',
      phone: 'DEMO-002',
      address: 'Sample Avenue, Quezon City',
      privateNotesEncrypted: encrypt(
        'Demo supplier: invoices are reviewed every Friday.',
        config.encryptionKey
      ),
    },
    {
      name: 'Forma Workspace',
      nameKey: 'forma workspace',
      contactPerson: 'Dani Flores',
      email: 'team@forma.example',
      phone: 'DEMO-003',
      address: 'Example Center, Makati',
    },
  ]);
  const rows = [
    ['Wireless mouse', 'ELC-001', 0, 0, 45000, 48, 10],
    ['Mechanical keyboard', 'ELC-002', 0, 0, 185000, 24, 8],
    ['USB-C hub', 'ELC-003', 0, 0, 120000, 6, 10],
    ['27-inch monitor', 'ELC-004', 0, 0, 850000, 12, 4],
    ['A4 copy paper', 'OFC-001', 1, 1, 25000, 85, 20],
    ['Gel pen set', 'OFC-002', 1, 1, 12500, 64, 15],
    ['Sticky notes', 'OFC-003', 1, 1, 6500, 8, 15],
    ['Desk organizer', 'OFC-004', 1, 1, 32000, 32, 10],
    ['Ergonomic chair', 'FRN-001', 2, 2, 425000, 9, 5],
    ['Standing desk', 'FRN-002', 2, 2, 790000, 0, 3],
    ['Laptop sleeve', 'ACC-001', 3, 0, 55000, 28, 8],
    ['Desk mat', 'ACC-002', 3, 2, 38000, 3, 8],
  ];
  for (let index = 0; index < rows.length; index++) {
    const [name, sku, category, supplier, costCentavos, opening, reorderLevel] = rows[index];
    const product = await Product.create({
      name,
      sku,
      category: categories[category]._id,
      supplier: suppliers[supplier]._id,
      costCentavos,
      reorderLevel,
      unit: 'pcs',
      description: `Fictional sample product for the Inventra inventory demonstration.`,
    });
    if (opening > 0) {
      const movement = await recordMovement(
        {
          product: String(product._id),
          type: 'in',
          quantity: opening + 3,
          reference: `OPEN-${String(index + 1).padStart(3, '0')}`,
          reason: 'Opening demo inventory',
          requestId: crypto.randomUUID(),
        },
        admin
      );
      await StockMovement.updateOne(
        { _id: movement._id },
        { $set: { createdAt: new Date(Date.now() - (6 - (index % 3)) * 86400000 - 3600000) } },
        { timestamps: false }
      );
      const issue = await recordMovement(
        {
          product: String(product._id),
          type: 'out',
          quantity: 3,
          reference: `ISS-${String(index + 1).padStart(3, '0')}`,
          reason: 'Fictional customer order',
          requestId: crypto.randomUUID(),
        },
        staff
      );
      await StockMovement.updateOne(
        { _id: issue._id },
        { $set: { createdAt: new Date(Date.now() - (index % 4) * 86400000) } },
        { timestamps: false }
      );
    }
  }
  console.log(
    'Fictional demo records created. Admin: admin@inventra.test / Admin@12345. Staff: staff@inventra.test / Staff@12345.'
  );
}
async function main() {
  const config = getConfig();
  await connectDatabase(config.mongoUri);
  await initializeModels();
  try {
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
