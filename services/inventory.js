const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const { AppError, notFound } = require('../utils/errors');

// Touch referenced documents inside the same transaction as the product write.
// This serializes product assignment against category/supplier deletion.
async function lockReferences(categoryId, supplierId, session) {
  notFound(
    await Category.findByIdAndUpdate(categoryId, { $inc: { revision: 1 } }, { session }),
    'Category'
  );
  notFound(
    await Supplier.findByIdAndUpdate(supplierId, { $inc: { revision: 1 } }, { session }),
    'Supplier'
  );
}
async function saveProduct(id, data, { initialStock = 0, user } = {}) {
  if (!id) {
    if (!Number.isSafeInteger(initialStock) || initialStock < 0 || initialStock > 1000000)
      throw new AppError('Initial stock must be a whole number between 0 and 1000000.');
    if (initialStock > 0 && !mongoose.isObjectIdOrHexString(user?._id))
      throw new AppError('An authenticated user is required to record opening stock.', 403);
  }
  const productData = { ...data };
  delete productData.quantity;
  delete productData.initialStock;
  return mongoose.connection.transaction(async (session) => {
    await lockReferences(productData.category, productData.supplier, session);
    if (!id) {
      const [product] = await Product.create(
        [{ ...productData, quantity: initialStock }],
        { session }
      );
      if (initialStock > 0)
        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'in',
              quantity: initialStock,
              balanceAfter: initialStock,
              performedBy: user._id,
              reference: 'Opening stock',
              reason: 'Initial stock recorded when product was created.',
              requestId: `opening:${product._id}`,
            },
          ],
          { session }
        );
      return product;
    }
    return notFound(
      await Product.findByIdAndUpdate(
        id,
        { $set: productData, $inc: { revision: 1 } },
        { session, returnDocument: 'after', runValidators: true }
      ),
      'Product'
    );
  });
}
async function deleteProduct(id) {
  return mongoose.connection.transaction(async (session) => {
    const product = notFound(
      await Product.findByIdAndUpdate(
        id,
        { $inc: { revision: 1 } },
        { session, returnDocument: 'after' }
      ),
      'Product'
    );
    const history = await StockMovement.updateMany(
      { product: product._id },
      {
        $set: {
          productSnapshot: { name: product.name, sku: product.sku, unit: product.unit },
        },
      },
      { session, runValidators: true, timestamps: false }
    );
    await Product.deleteOne({ _id: product._id }, { session });
    return { movementCount: history.matchedCount };
  });
}
async function deleteReference(Model, field, id) {
  return mongoose.connection.transaction(async (session) => {
    notFound(await Model.findByIdAndUpdate(id, { $inc: { revision: 1 } }, { session }), 'Record');
    if (await Product.exists({ [field]: id }).session(session))
      throw new AppError(
        'This record is used by a product. Reassign its products before deleting it.',
        409
      );
    await Model.deleteOne({ _id: id }, { session });
  });
}
async function recordMovement(data, user) {
  if (data.type === 'adjustment' && user.role !== 'admin')
    throw new AppError('Only administrators can make stock adjustments.', 403);
  if (data.quantity === 0 || (data.type !== 'adjustment' && data.quantity < 0))
    throw new AppError(
      'Stock in and stock out need a positive quantity; adjustments need a nonzero signed quantity.'
    );
  return mongoose.connection.transaction(async (session) => {
    const existing = await StockMovement.findOne({ requestId: data.requestId }).session(session);
    if (existing) {
      const sameRequest =
        String(existing.product) === String(data.product).toLowerCase() &&
        existing.type === data.type &&
        existing.quantity === data.quantity &&
        String(existing.performedBy) === String(user._id) &&
        existing.reference === data.reference &&
        existing.reason === data.reason;
      if (!sameRequest)
        throw new AppError('This stock request has already been used. Reload the form.', 409);
      return existing; // Safely handle a double-click or a retried request.
    }
    const delta = data.type === 'out' ? -data.quantity : data.quantity;
    const product = await Product.findOneAndUpdate(
      {
        _id: data.product,
        quantity: delta < 0 ? { $gte: -delta } : { $lte: 1000000 - delta },
      },
      { $inc: { quantity: delta, revision: 1 } },
      { returnDocument: 'after', session, runValidators: true }
    );
    if (!product) {
      notFound(await Product.findById(data.product).session(session), 'Product');
      throw new AppError(
        delta < 0
          ? 'Not enough stock. The movement was not saved.'
          : 'This movement would exceed the limit of 1,000,000 units.'
      );
    }
    const [movement] = await StockMovement.create(
      [{ ...data, balanceAfter: product.quantity, performedBy: user._id }],
      { session }
    );
    return movement;
  });
}
module.exports = { saveProduct, deleteProduct, deleteReference, recordMovement };
