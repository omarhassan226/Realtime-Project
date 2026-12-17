const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatarColor: { type: String, default: '#6366f1' },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['admin', 'manager', 'member'],
      default: 'member',
    },
    // Settings used by the Global Notification Engine when routingMode === 'BY_SETTINGS'
    notificationSettings: {
      receiveAllDeptRequests: { type: Boolean, default: true },
      receiveUrgentOnly: { type: Boolean, default: false },
      subscribedCategories: {
        type: [String],
        default: ['general'],
      },
      notifyOnChatMessages: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
