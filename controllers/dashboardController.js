const Product = require('../models/Product');
const Category = require('../models/Category');
const StockMovement = require('../models/StockMovement');
const { FRAGRANCE_CATEGORIES, fragranceFilter } = require('../config/fragrances');
exports.index = async (req, res) => {
  const now = new Date();
  // Group the same Manila calendar dates used by the interface.
  const manila = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const midnightUTC =
    Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate()) -
    8 * 60 * 60 * 1000;
  const start = new Date(midnightUTC - 6 * 86400000);
  const profile = fragranceFilter();
  const [
    summary,
    usedCategories,
    usedSuppliers,
    movementsToday,
    lowStock,
    recent,
    activity,
    totalProducts,
    categoryRecords,
    categoryTotals,
    brands,
  ] = await Promise.all([
    Product.aggregate([
      { $match: profile },
      {
        $group: {
          _id: null,
          products: { $sum: 1 },
          units: { $sum: '$quantity' },
          value: {
            $sum: {
              $cond: ['$pricingPending', 0, { $multiply: ['$quantity', '$costCentavos'] }],
            },
          },
          retailValue: {
            $sum: {
              $cond: [
                '$pricingPending',
                0,
                { $multiply: ['$quantity', '$sellingPriceCentavos'] },
              ],
            },
          },
          pendingPrices: { $sum: { $cond: ['$pricingPending', 1, 0] } },
          out: { $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] } },
          bottles: { $sum: { $cond: [{ $eq: ['$unit', 'bottle'] }, '$quantity', 0] } },
          low: { $sum: { $cond: [{ $lte: ['$quantity', '$reorderLevel'] }, 1, 0] } },
        },
      },
    ]),
    Product.distinct('category', profile),
    Product.distinct('supplier', profile),
    StockMovement.countDocuments({ createdAt: { $gte: new Date(midnightUTC) } }),
    Product.find({ ...profile, $expr: { $lte: ['$quantity', '$reorderLevel'] } })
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
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: 'Asia/Manila',
              },
            },
            type: '$type',
          },
          total: { $sum: '$quantity' },
        },
      },
    ]),
    Product.countDocuments(),
    Category.find({
      nameKey: { $in: FRAGRANCE_CATEGORIES.map((name) => name.toLowerCase()) },
    }).lean(),
    Product.aggregate([
      { $match: profile },
      { $group: { _id: '$category', count: { $sum: 1 }, units: { $sum: '$quantity' } } },
    ]),
    Product.distinct('brand', profile),
  ]);
  const stats = summary[0] || {
    products: 0,
    units: 0,
    value: 0,
    low: 0,
    bottles: 0,
    retailValue: 0,
    pendingPrices: 0,
    out: 0,
  };
  const fragranceStats = {
    profiles: stats.products,
    bottles: stats.bottles,
    legacyProducts: totalProducts - stats.products,
    retailValue: stats.retailValue,
  };
  const fragranceMix = FRAGRANCE_CATEGORIES.map((name) => {
    const category = categoryRecords.find((item) => item.nameKey === name.toLowerCase());
    const count = categoryTotals.find((item) => String(item._id) === String(category?._id));
    return {
      name,
      count: count?.count || 0,
      units: count?.units || 0,
      categoryId: category ? String(category._id) : null,
    };
  });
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
    stats,
    fragranceStats,
    fragranceMix,
    categories: usedCategories.length,
    suppliers: usedSuppliers.length,
    movementsToday,
    lowStock,
    recent,
    chart,
    brands: brands.sort((a, b) => a.localeCompare(b, 'en')),
  });
};
