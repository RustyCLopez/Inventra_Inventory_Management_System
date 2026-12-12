const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const { saveProduct } = require('./inventory');
const { encrypt } = require('../utils/encryption');
const {
  FRAGRANCE_CATEGORIES,
  FICTIONAL_BRANDS,
  SAMPLE_FRAGRANCES,
} = require('../config/fragrances');

// This is an explicit, repeatable catalog import. Existing records, stock,
// passwords and movement history are never overwritten by classroom examples.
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
  for (const [index, brand] of FICTIONAL_BRANDS.entries()) {
    const name = `${brand.name} Demo Distribution`;
    suppliers.push(
      await Supplier.findOneAndUpdate(
        { nameKey: name.toLowerCase() },
        {
          $setOnInsert: {
            name,
            nameKey: name.toLowerCase(),
            contactPerson: `Fictional Contact ${index + 1}`,
            email: `fragrances-${index + 1}@supplier.example`,
            phone: `DEMO-FR-${index + 1}`,
            address: 'Fictional fragrance warehouse, Philippines',
            privateNotesEncrypted: encrypt(
              'Fictional classroom supplier. Sample terms: review every delivery before receiving bottles. No real financial information.',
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
  for (const sample of SAMPLE_FRAGRANCES) {
    let product = await Product.findOne({ sku: sample.sku });
    if (!product) {
      const { categoryName, initialStock, ...fields } = sample;
      const category = categories.find((item) => item.nameKey === categoryName.toLowerCase());
      const supplier =
        suppliers[FICTIONAL_BRANDS.findIndex((brand) => brand.name === sample.brand)];
      try {
        product = await saveProduct(null, {
          ...fields,
          category: category._id,
          supplier: supplier._id,
          description: `${fields.description} Sample prices only; not a real product or supplier quotation.`,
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
