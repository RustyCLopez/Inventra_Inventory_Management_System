const crypto = require('node:crypto');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { recordMovement } = require('../services/inventory');
const v = require('../utils/validation');
const { AppError, userMessage } = require('../utils/errors');
const { flash } = require('../utils/view');
async function products() {
  return Product.find().sort({ name: 1 }).select('name sku quantity unit').lean();
}
exports.index = async (req, res) => {
  const q = v.text(req.query.q, 'Search', 100);
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  const productId = typeof req.query.product === 'string' ? req.query.product : '';
  const filter = {};
  if (['in', 'out', 'adjustment'].includes(type)) filter.type = type;
  if (productId) filter.product = v.id(productId, 'Product');
  if (q) {
    const pattern = new RegExp(v.escapedSearch(q), 'i');
    const matches = await Product.find({ $or: [{ name: pattern }, { sku: pattern }] })
      .select('_id')
      .lean();
    filter.$or = [
      { product: { $in: matches.map((item) => item._id) } },
      { 'productSnapshot.name': pattern },
      { 'productSnapshot.sku': pattern },
      { reference: pattern },
      { reason: pattern },
    ];
  }
  const { page, limit } = v.paging(req.query);
  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .populate('product')
      .populate('performedBy', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  const pages = Math.max(1, Math.ceil(total / limit));
  if (page > pages) return res.redirect(302, res.locals.pageLink(pages));
  res.render('movements/index', {
    title: 'Stock movements',
    movements,
    total,
    q,
    type,
    productId,
    page,
    pages,
  });
};
exports.newForm = async (req, res) =>
  res.render('movements/form', {
    title: 'Record movement',
    products: await products(),
    movement: {
      product: typeof req.query.product === 'string' ? req.query.product : '',
      type: 'in',
      requestId: crypto.randomUUID(),
    },
    error: null,
  });
exports.create = async (req, res, next) => {
  try {
    const type = v.choice(req.body.type, ['in', 'out', 'adjustment'], 'Movement type');
    const requestId = v.text(req.body.requestId, 'Request ID', 36, true);
    if (!/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId))
      throw new AppError('Invalid stock request. Reload the form.');
    const data = {
      product: v.id(req.body.product, 'Product'),
      type,
      quantity: v.integer(req.body.quantity, 'Quantity', type === 'adjustment' ? -1000000 : 1),
      reference: v.text(req.body.reference, 'Reference', 80),
      reason: v.text(req.body.reason, 'Reason', 300, true),
      requestId,
    };
    const movement = await recordMovement(data, req.user);
    flash(req, 'success', 'Stock movement recorded and balance updated.');
    const destination = (await Product.exists({ _id: movement.product }))
      ? `/products/${movement.product}`
      : `/movements?product=${movement.product}`;
    res.redirect(303, destination);
  } catch (error) {
    const message = userMessage(error);
    if (!message) return next(error);
    if (error.status === 403) return next(error);
    res
      .status(error.status || 400)
      .render('movements/form', {
        title: 'Record movement',
        products: await products(),
        movement: req.body,
        error: message,
      });
  }
};
