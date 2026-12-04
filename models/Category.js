const mongoose = require('mongoose');
const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    nameKey: { type: String, required: true, unique: true },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true }
);
module.exports = mongoose.model('Category', categorySchema);
