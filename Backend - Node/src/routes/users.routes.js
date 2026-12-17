const express = require('express');
const User = require('../models/User');
const presenceStore = require('../realtime/presenceStore');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/users - List all users with department info and live online status
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.departmentId) {
      filter.departmentId = req.query.departmentId;
    }

    const users = await User.find(filter)
      .populate('departmentId', 'name code')
      .sort({ name: 1 })
      .lean();

    const enriched = users.map((u) => ({
      ...u,
      isOnline: presenceStore.isOnline(u._id),
    }));

    res.json(enriched);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/:id/settings - Update user's notification settings
router.patch('/:id/settings', requireAuth, async (req, res, next) => {
  try {
    if (String(req.user._id) !== String(req.params.id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You can only update your own settings' });
    }

    const { receiveAllDeptRequests, receiveUrgentOnly, subscribedCategories, notifyOnChatMessages } =
      req.body;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          'notificationSettings.receiveAllDeptRequests': Boolean(receiveAllDeptRequests),
          'notificationSettings.receiveUrgentOnly': Boolean(receiveUrgentOnly),
          'notificationSettings.subscribedCategories': Array.isArray(subscribedCategories)
            ? subscribedCategories
            : ['general'],
          'notificationSettings.notifyOnChatMessages':
            notifyOnChatMessages === undefined ? true : Boolean(notifyOnChatMessages),
        },
      },
      { new: true }
    )
      .populate('departmentId', 'name code')
      .lean();

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/:id/role - Assign role & department (Admin / Manager only)
router.patch('/:id/role', requireAuth, requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const { role, departmentId } = req.body;
    const allowedRoles = ['admin', 'manager', 'member'];
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    const update = { role };
    if (departmentId) update.departmentId = departmentId;

    const updated = await User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true })
      .populate('departmentId', 'name code')
      .lean();

    if (!updated) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
