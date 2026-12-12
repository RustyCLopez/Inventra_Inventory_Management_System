const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const { saveProduct } = require('./inventory');
const { encrypt } = require('../utils/encryption');
const { FRAGRANCE_CATEGORIES, FRAGRANCE_CATALOG } = require('../config/fragrances');

// This is an explicit, repeatable catalog import. Existing records, stock,
// passwords and movement history are never overwritten by catalog imports.
async function initializeFragranceCatalog(config) {
  const categories = [];
  for (const name of FRAGRANCE_CATEGORIES) {
    categories.push(
      await Category.findOneAndUpdate(
        { nameKey: name.toLowerCase() },
        {
          $setOnInsert: {
            name,
            nameKey: name.toLowerCase(),
            description: `${name} in the Inventra fragrance collection.`,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true, timestamps: false }
      )
    );
  }
  const suppliers = [];
  for (const collection of ['Designer', 'Middle Eastern', 'Local']) {
    const name = `${collection} sourcing - supplier pending`;
    suppliers.push(
      await Supplier.findOneAndUpdate(
        { nameKey: name.toLowerCase() },
        {
          $setOnInsert: {
            name,
            nameKey: name.toLowerCase(),
            contactPerson: '',
            email: '',
            phone: '',
            address: '',
            privateNotesEncrypted: encrypt(
              'Internal sourcing record. Add verified supplier contact details before receiving a delivery. A catalog brand does not establish a supplier relationship.',
              config.encryptionKey
            ),
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true, returnDocument: 'after', runValidators: true, timestamps: false }
      )
    );
  }
  const products = [];
  let created = 0;
  for (const sample of FRAGRANCE_CATALOG) {
    let product = await Product.findOne({ sku: sample.sku });
    if (!product) {
      const { categoryName, ...fields } = sample;
      const category = categories.find((item) => item.nameKey === categoryName.toLowerCase());
      const supplier = suppliers[FRAGRANCE_CATEGORIES.indexOf(categoryName)];
      try {
        product = await saveProduct(null, {
          ...fields,
          category: category._id,
          supplier: supplier._id,
        });
        created++;
      } catch (error) {
        if (error.code !== 11000) throw error;
        product = await Product.findOne({ sku: sample.sku });
        if (!product) throw error;
      }
    }
    products.push(product);
  }
  return { categories, suppliers, products, created, skipped: products.length - created };
}

module.exports = { initializeFragranceCatalog };
