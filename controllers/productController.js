const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const inventory = require('../services/inventory');
const v = require('../utils/validation');
const { notFound, userMessage, AppError } = require('../utils/errors');
const { flash } = require('../utils/view');
const { CONCENTRATIONS, fragranceFilter } = require('../config/fragrances');
const concentrations = CONCENTRATIONS.filter(Boolean);
const fragranceFields = ['brand', 'volumeMl', 'concentration', 'sellingPrice'];
function hasValue(value) {
  return value != null && (typeof value !== 'string' || value.trim() !== '');
}
function hasStoredProfile(product) {
  return Boolean(
    product &&
    [product.brand, product.volumeMl, product.concentration, product.sellingPriceCentavos].some(
      hasValue
    )
  );
}
async function options() {
  const [categories, suppliers] = await Promise.all([
    Category.find().sort({ name: 1 }).lean(),
    Supplier.find().sort({ name: 1 }).lean(),
  ]);
  return { categories, suppliers, concentrations };
}
function parse(body, { editing, existing } = {}) {
  const sku = v.text(body.sku, 'SKU', 40, true).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(sku))
    throw new AppError('SKU can contain letters, numbers, hyphens, and underscores.');
  const data = {
    name: v.text(body.name, 'Product name', 120, true),
    sku,
    description: v.text(body.description, 'Description', 1000),
    category: v.id(body.category, 'Category'),
    supplier: v.id(body.supplier, 'Supplier'),
    unit: v.choice(body.unit, ['bottle', 'pcs', 'box', 'pack', 'kg', 'liter', 'set'], 'Unit'),
    costCentavos: v.money(body.cost),
    reorderLevel: v.integer(body.reorderLevel, 'Reorder level'),
  };
  const suppliedProfile = fragranceFields.some((field) => Object.hasOwn(body, field));
  // Older clients can continue editing generic records without erasing a profile.
  if (editing && !suppliedProfile) return data;
  const requiresProfile =
    !editing ||
    hasStoredProfile(existing) ||
    fragranceFields.some((field) => hasValue(body[field]));
  if (requiresProfile) {
    Object.assign(data, {
      brand: v.text(body.brand, 'Brand', 80, true),
      volumeMl: v.decimal(body.volumeMl, 'Bottle size (mL)', 1, 2000),
      concentration: v.choice(body.concentration, concentrations, 'Concentration'),
      sellingPriceCentavos: v.money(body.sellingPrice, 'Selling price'),
      pricingPending: false,
    });
  } else {
    Object.assign(data, {
      brand: '',
      volumeMl: null,
      concentration: '',
      sellingPriceCentavos: null,
    });
  }
  return data;
}
exports.index = async (req, res) => {
  const q = v.text(req.query.q, 'Search', 100);
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const brand = v.text(req.query.brand, 'Brand', 80);
  const concentration = v.text(req.query.concentration, 'Concentration', 40);
  const catalog = req.query.catalog === 'all' ? 'all' : 'fragrances';
  const view = req.query.view === 'table' ? 'table' : 'grid';
  const pricing = req.query.pricing === 'pending' ? 'pending' : '';
  const sort = ['name', 'newest', 'quantity', 'value'].includes(req.query.sort)
    ? req.query.sort
    : 'newest';
  const filter = catalog === 'all' ? {} : fragranceFilter();
  if (q) {
    const regex = new RegExp(v.escapedSearch(q), 'i');
    filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }, { concentration: regex }];
  }
  if (category) filter.category = v.id(category, 'Category');
  if (brand) filter.brand = new RegExp(`^${v.escapedSearch(brand)}$`, 'i');
  if (concentration)
    filter.concentration = v.choice(concentration, concentrations, 'Concentration');
  if (status === 'low')
    filter.$expr = {
      $and: [{ $lte: ['$quantity', '$reorderLevel'] }, { $gt: ['$quantity', 0] }],
    };
  if (status === 'out') filter.quantity = 0;
  if (status === 'healthy') filter.$expr = { $gt: ['$quantity', '$reorderLevel'] };
  if (pricing) filter.pricingPending = true;
  const { page, limit } = v.paging(req.query);
  const sorts = {
    name: { name: 1, _id: 1 },
    newest: { createdAt: -1, _id: -1 },
    quantity: { quantity: 1, name: 1 },
    value: { costCentavos: -1, name: 1 },
  };
  const [products, total, categories, distinctBrands, allCount, fragranceCount] =
    await Promise.all([
      Product.find(filter)
        .populate('category supplier')
        .sort(sorts[sort])
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
      Category.find().sort({ name: 1 }).lean(),
      Product.distinct('brand', { brand: { $nin: ['', null] } }),
      Product.countDocuments(),
      Product.countDocuments(fragranceFilter()),
    ]);
  const pages = Math.max(1, Math.ceil(total / limit));
  if (page > pages) return res.redirect(302, res.locals.pageLink(pages));
  res.render('products/index', {
    title: catalog === 'all' ? 'All inventory' : 'Fragrances',
    products,
    categories,
    brands: distinctBrands
      .filter((item) => typeof item === 'string' && item.trim())
      .sort((a, b) => a.localeCompare(b, 'en')),
    concentrations,
    catalog,
    view,
    pricing,
    legacyCount: allCount - fragranceCount,
    total,
    page,
    pages,
    q,
    category,
    status,
    brand,
    concentration,
    sort,
  });
};
exports.newForm = async (req, res) =>
  res.render('products/form', {
    title: 'Add fragrance',
    product: {
      unit: 'bottle',
      cost: '',
      sellingPrice: '',
      brand: '',
      volumeMl: '',
      concentration: '',
      reorderLevel: 10,
      initialStock: 0,
    },
    editing: false,
    profileRequired: true,
    error: null,
    ...(await options()),
  });
exports.editForm = async (req, res) => {
  const product = notFound(await Product.findById(v.id(req.params.id)).lean(), 'Product');
  product.cost = product.pricingPending ? '' : (product.costCentavos / 100).toFixed(2);
  product.sellingPrice =
    product.pricingPending || product.sellingPriceCentavos == null
      ? ''
      : (product.sellingPriceCentavos / 100).toFixed(2);
  res.render('products/form', {
    title: 'Edit product',
    product,
    editing: true,
    profileRequired: hasStoredProfile(product),
    error: null,
    ...(await options()),
  });
};
exports.save = async (req, res, next) => {
  const editing = Boolean(req.params.id);
  let storedProfileRequired = !editing;
  try {
    const id = editing ? v.id(req.params.id) : null;
    const existing = editing
      ? notFound(
          await Product.findById(id)
            .select('brand volumeMl concentration sellingPriceCentavos')
            .lean(),
          'Product'
        )
      : null;
    storedProfileRequired = !editing || hasStoredProfile(existing);
    const initialStock = editing
      ? 0
      : v.integer(
          req.body.initialStock === undefined ? '0' : req.body.initialStock,
          'Initial stock'
        );
    const product = await inventory.saveProduct(id, parse(req.body, { editing, existing }), {
      initialStock,
      user: req.user,
    });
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
    res.status(error.status || 400).render('products/form', {
      title: editing ? 'Edit product' : 'Add fragrance',
      product: { ...req.body, _id: req.params.id },
      editing,
      profileRequired: storedProfileRequired,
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
