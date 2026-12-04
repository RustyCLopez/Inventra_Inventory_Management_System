const mongoose = require('mongoose');
const movementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    type: { type: String, enum: ['in', 'out', 'adjustment'], required: true },
    quantity: {
      type: Number,
      required: true,
      validate: {
        validator: (value) =>
          Number.isSafeInteger(value) && value !== 0 && Math.abs(value) <= 1000000,
        message: 'Quantity must be a nonzero integer.',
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
