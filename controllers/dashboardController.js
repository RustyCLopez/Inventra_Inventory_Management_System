const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
exports.index = async (req, res) => {
  const now = new Date();
  // Group the same Manila calendar dates used by the interface.
  const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const midnightUTC =
    Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()) -
    8 * 60 * 60 * 1000;
  const start = new Date(midnightUTC - 6 * 86400000);
  const [summary, categories, suppliers, movementsToday, lowStock, recent, activity] =
    await Promise.all([
      Product.aggregate([
        {
          $group: {
            _id: null,
            products: { $sum: 1 },
            units: { $sum: '$quantity' },
            value: { $sum: { $multiply: ['$quantity', '$costCentavos'] } },
            low: { $sum: { $cond: [{ $lte: ['$quantity', '$reorderLevel'] }, 1, 0] } },
          },
        },
      ]),
      Category.countDocuments(),
      Supplier.countDocuments(),
      StockMovement.countDocuments({ createdAt: { $gte: new Date(midnightUTC) } }),
      Product.find({ $expr: { $lte: ['$quantity', '$reorderLevel'] } })
        .populate('category')
        .sort({ quantity: 1, name: 1 })
        .limit(5)
        .lean(),
      StockMovement.find()
        .populate('product')
        .populate('performedBy', 'name')
        .sort({ createdAt: -1, _id: -1 })
        .limit(5)
        .lean(),
      StockMovement.aggregate([
        { $match: { createdAt: { $gte: start }, type: { $in: ['in', 'out'] } } },
        {
          $group: {
            _id: {
              day: {
                $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Manila' },
              },
              type: '$type',
            },
            total: { $sum: '$quantity' },
          },
        },
      ]),
    ]);
  const chart = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start.getTime() + index * 86400000 + 8 * 3600000);
    const key = day.toISOString().slice(0, 10);
    return {
      label: day.toLocaleDateString('en-PH', { weekday: 'short', timeZone: 'UTC' }),
      in: activity.find((row) => row._id.day === key && row._id.type === 'in')?.total || 0,
      out: activity.find((row) => row._id.day === key && row._id.type === 'out')?.total || 0,
    };
  });
  res.render('dashboard', {
    title: 'Overview',
    stats: summary[0] || { products: 0, units: 0, value: 0, low: 0 },
    categories,
    suppliers,
    movementsToday,
    lowStock,
    recent,
    chart,
  });
};
