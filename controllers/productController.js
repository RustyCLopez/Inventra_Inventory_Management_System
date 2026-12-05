const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const inventory = require('../services/inventory');
const v = require('../utils/validation');
const { notFound, userMessage, AppError } = require('../utils/errors');
const { flash } = require('../utils/view');
async function options() {
  const [categories, suppliers] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Supplier.find().sort({ name: 1 }).lean(),
  ]);
  return { categories, suppliers };
}
function parse(body) {
  const sku = v.text(body.sku, 'SKU', 40, true).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(sku))
    throw new AppError('SKU can contain letters, numbers, hyphens, and underscores.');
  return {
    name: v.text(body.name, 'Product name', 120, true),
    sku,
    description: v.text(body.description, 'Description', 1000),
    category: v.id(body.category, 'Category'),
    supplier: v.id(body.supplier, 'Supplier'),
    unit: v.choice(body.unit, ['pcs', 'box', 'pack', 'kg', 'liter', 'set'], 'Unit'),
    costCentavos: v.money(body.cost),
    reorderLevel: v.integer(body.reorderLevel, 'Reorder level'),
  };
}
exports.index = async (req, res) => {
  const q = v.text(req.query.q, 'Search', 100);
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const sort = ['name', 'newest', 'quantity', 'value'].includes(req.query.sort)
    ? req.query.sort
    : 'newest';
  const filter = {};
  if (q) {
    const regex = new RegExp(v.escapedSearch(q), 'i');
    filter.$or = [{ name: regex }, { sku: regex }];
  }
  if (category) filter.category = v.id(category, 'Category');
  if (status === 'low')
    filter.$expr = { $and: [{ $lte: ['$quantity', '$reorderLevel'] }, { $gt: ['$quantity', 0] }] };
  if (status === 'out') filter.quantity = 0;
  if (status === 'healthy') filter.$expr = { $gt: ['$quantity', '$reorderLevel'] };
  const { page, limit } = v.paging(req.query);
  const sorts = {
    name: { name: 1, _id: 1 },
    newest: { createdAt: -1, _id: -1 },
    quantity: { quantity: 1, name: 1 },
    value: { costCentavos: -1, name: 1 },
  };
  const [products, total, categories] = await Promise.all([
    Product.find(filter)
      .populate('category supplier')
      .sort(sorts[sort])
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
    Category.find().sort({ name: 1 }).lean(),
  ]);
  const pages = Math.max(1, Math.ceil(total / limit));
  if (page > pages) return res.redirect(302, res.locals.pageLink(pages));
  res.render('products/index', {
    title: 'Products',
    products,
    categories,
    total,
    page,
    pages,
    q,
    category,
    status,
    sort,
  });
};
exports.newForm = async (req, res) =>
  res.render('products/form', {
    title: 'Add product',
    product: { unit: 'pcs', cost: '', reorderLevel: 10, initialStock: 0 },
    editing: false,
    error: null,
    ...(await options()),
  });
exports.editForm = async (req, res) => {
  const product = notFound(await Product.findById(v.id(req.params.id)).lean(), 'Product');
  product.cost = (product.costCentavos / 100).toFixed(2);
  res.render('products/form', {
    title: 'Edit product',
    product,
    editing: true,
    error: null,
    ...(await options()),
  });
};
exports.save = async (req, res, next) => {
  const editing = Boolean(req.params.id);
  try {
    const initialStock = editing
      ? 0
      : v.integer(
          req.body.initialStock === undefined ? '0' : req.body.initialStock,
          'Initial stock'
        );
    const product = await inventory.saveProduct(
      editing ? v.id(req.params.id) : null,
      parse(req.body),
      { initialStock, user: req.user }
    );
    flash(
      req,
      'success',
      editing
        ? 'Product updated.'
        : initialStock > 0
          ? `Product created with ${initialStock.toLocaleString('en-PH')} ${product.unit} of opening stock.`
          : 'Product created. Record a stock-in to add its opening balance.'
    );
    res.redirect(303, `/products/${product._id}`);
  } catch (error) {
    const message = userMessage(error);
    if (!message) return next(error);
    res
      .status(error.status || 400)
      .render('products/form', {
        title: editing ? 'Edit product' : 'Add product',
        product: { ...req.body, _id: req.params.id },
        editing,
        error: message,
        ...(await options()),
      });
  }
};
exports.show = async (req, res) => {
  const product = notFound(
    await Product.findById(v.id(req.params.id)).populate('category supplier').lean(),
    'Product'
  );
  const [movements, movementCount] = await Promise.all([
    StockMovement.find({ product: product._id })
      .populate('performedBy', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .limit(10)
      .lean(),
    StockMovement.countDocuments({ product: product._id }),
  ]);
  res.render('products/show', { title: product.name, product, movements, movementCount });
};
exports.remove = async (req, res) => {
  const { movementCount } = await inventory.deleteProduct(v.id(req.params.id));
  flash(
    req,
    'success',
    movementCount > 0
      ? 'Product deleted. Its stock movement history was retained.'
      : 'Product deleted.'
  );
  res.redirect(303, '/products');
};
