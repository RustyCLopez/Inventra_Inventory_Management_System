const mongoose = require('mongoose');
const supplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    nameKey: { type: String, required: true, unique: true },
    contactPerson: { type: String, trim: true, maxlength: 80, default: '' },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 120,
      match: /^(?:[^\s@]+@[^\s@]+\.[^\s@]+)?$/,
      default: '',
    },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
    address: { type: String, trim: true, maxlength: 240, default: '' },
    privateNotesEncrypted: { type: String, select: false, default: '' },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);
module.exports = mongoose.model('Supplier', supplierSchema);
