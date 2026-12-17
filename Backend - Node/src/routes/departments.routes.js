const express = require('express');
const Department = require('../models/Department');
const User = require('../models/User');

const router = express.Router();

// GET /api/departments - List all departments with their users
router.get('/', async (req, res, next) => {
  try {
    const [departments, users] = await Promise.all([
      Department.find().sort({ name: 1 }).lean(),
      User.find().sort({ role: 1, name: 1 }).lean(),
    ]);

    const result = departments.map((dept) => ({
      ...dept,
      members: users.filter((u) => String(u.departmentId) === String(dept._id)),
    }));

    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
