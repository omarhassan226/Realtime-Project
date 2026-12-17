const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    defaultRoutingMode: {
      type: String,
      enum: ['ALL_DEPARTMENT', 'BY_SETTINGS'],
      default: 'ALL_DEPARTMENT',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Department', departmentSchema);
