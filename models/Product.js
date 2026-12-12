const mongoose = require('mongoose');
const { CONCENTRATIONS } = require('../config/fragrances');
const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    sku: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      unique: true,
      maxlength: 40,
      match: /^[A-Z0-9][A-Z0-9_-]*$/,
    },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    brand: { type: String, trim: true, maxlength: 80, default: '' },
    volumeMl: {
      type: Number,
      default: null,
      min: 1,
      max: 2000,
      validate: {
        validator: (value) =>
          value == null || (Number.isFinite(value) && Number(value.toFixed(2)) === value),
        message: 'Bottle size must have no more than two decimal places.',
      },
    },
    concentration: {
      type: String,
      enum: CONCENTRATIONS,
      default: '',
    },
    sellingPriceCentavos: {
      type: Number,
      default: null,
      min: 0,
      max: 100000000,
      validate: (value) => value == null || Number.isSafeInteger(value),
    },
    pricingPending: { type: Boolean, default: false },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: true,
      index: true,
    },
    unit: {
      type: String,
      enum: ['bottle', 'pcs', 'box', 'pack', 'kg', 'liter', 'set'],
      default: 'pcs',
      required: true,
    },
    costCentavos: {
      type: Number,
      required: true,
      min: 0,
      max: 100000000,
      validate: Number.isSafeInteger,
    },
    quantity: {
      type: Number,
      default: 0,
      min: 0,
      max: 1000000,
      validate: Number.isSafeInteger,
    },
    reorderLevel: {
      type: Number,
      default: 10,
      min: 0,
      max: 1000000,
      validate: Number.isSafeInteger,
    },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);
productSchema.index({ name: 1 });
module.exports = mongoose.model('Product', productSchema);
