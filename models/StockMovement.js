const mongoose = require('mongoose');
const productSnapshotSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
      match: /^[A-Z0-9][A-Z0-9_-]*$/,
    },
    unit: {
      type: String,
      required: true,
      enum: ['bottle', 'pcs', 'box', 'pack', 'kg', 'liter', 'set'],
    },
  },
  { _id: false }
);
const movementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    productSnapshot: { type: productSnapshotSchema, default: undefined },
    type: { type: String, enum: ['in', 'out', 'adjustment'], required: true },
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: function (value) {
          return (
            Number.isSafeInteger(value) &&
            value !== 0 &&
            Math.abs(value) <= 1000000 &&
            (this.type === 'adjustment' || value > 0)
          );
        },
        message:
          'Stock in and out need a positive whole number; adjustments need a nonzero whole number.',
      },
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
      validate: Number.isSafeInteger,
    },
    reference: { type: String, trim: true, maxlength: 80, default: '' },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    requestId: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);
movementSchema.index({ createdAt: -1 });
module.exports = mongoose.model('StockMovement', movementSchema);
