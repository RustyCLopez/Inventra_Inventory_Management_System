const crypto = require('node:crypto');
const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockMovement = require('../models/StockMovement');
const User = require('../models/User');

// Hash only the fields which can affect an inventory page. No session contents,
// password hashes, or encrypted notes are loaded or returned by this endpoint.
const sources = [
  [
    Product,
    'name sku brand volumeMl concentration sellingPriceCentavos pricingPending description category supplier unit costCentavos quantity reorderLevel updatedAt',
  ],
  [Category, 'name description updatedAt'],
  [Supplier, 'name contactPerson email phone address updatedAt'],
  [
    StockMovement,
    'product productSnapshot performedBy type quantity balanceAfter reference reason createdAt updatedAt',
  ],
  [User, 'name email role active updatedAt'],
];

let pending;
function getRevision() {
  // Coalesce simultaneous reads without retaining stale state between polls.
  // All Vercel instances calculate the same revision from the shared database.
  if (!pending) {
    pending = Promise.all(
      sources.map(async ([Model, fields]) => [
        Model.collection.collectionName,
        await Model.find().select(fields).sort({ _id: 1 }).lean(),
      ])
    )
      .then((records) => {
        const manilaDay = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
        return crypto
          .createHash('sha256')
          .update(JSON.stringify([manilaDay, records]))
          .digest('hex');
      })
      .finally(() => {
        pending = undefined;
      });
  }
  return pending;
}

async function sync(req, res) {
  res.json({
    revision: await getRevision(),
    user: { id: String(req.user._id), name: req.user.name, role: req.user.role },
    pollIntervalMs: 8000,
  });
}

async function pageRevision(req, res, next) {
  if (['GET', 'HEAD'].includes(req.method)) res.locals.syncRevision = await getRevision();
  next();
}

module.exports = { getRevision, sync, pageRevision };
