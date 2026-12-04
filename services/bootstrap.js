const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const v = require('../utils/validation');
async function initializeModels() {
  await Promise.all([
    User.init(),
    Category.init(),
    Supplier.init(),
    Product.init(),
    StockMovement.init(),
  ]);
}
async function bootstrapAdministrator() {
  if (await User.exists({})) return;
  if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) return;
  try {
    await User.create({
      name: v.text(process.env.ADMIN_NAME || 'Administrator', 'Name', 80, true),
      email: v.email(process.env.ADMIN_EMAIL, true),
      role: 'admin',
      passwordHash: await bcrypt.hash(v.password(process.env.ADMIN_PASSWORD), 12),
    });
    console.log(
      'Initial administrator created. Remove ADMIN_PASSWORD from the hosting environment after setup.'
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}
module.exports = { initializeModels, bootstrapAdministrator };
