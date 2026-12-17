const express = require('express');
const Request = require('../models/Request');
const notificationEngine = require('../services/notificationEngine');
const { getIO } = require('../realtime/socketServer');
const { requestRoom } = require('../realtime/roomManager');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/requests - List requests (optionally filter by departmentId or status)
router.get('/', async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.departmentId) filter.departmentId = req.query.departmentId;
    if (req.query.status) filter.status = req.query.status;

    const requests = await Request.find(filter)
      .populate('departmentId', 'name code')
      .populate('createdBy', 'name email avatarColor role')
      .populate('resolvedRecipients.userId', 'name email avatarColor')
      .sort({ createdAt: -1 })
      .lean();

    res.json(requests);
  } catch (err) {
    next(err);
  }
});

// GET /api/requests/:id - Get single request details
router.get('/:id', async (req, res, next) => {
  try {
    const request = await Request.findById(req.params.id)
      .populate('departmentId', 'name code')
      .populate('createdBy', 'name email avatarColor role')
      .populate('resolvedRecipients.userId', 'name email avatarColor')
      .lean();

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    res.json(request);
  } catch (err) {
    next(err);
  }
});

// POST /api/requests - Create a new request and trigger Global Notification Engine
router.post('/', async (req, res, next) => {
  try {
    const {
      title,
      description,
      category = 'general',
      priority = 'normal',
      departmentId,
      routingMode = 'ALL_DEPARTMENT',
      targetUserIds = [],
    } = req.body;

    const createdBy = req.user._id;
    const actor = req.user;

    if (!title || !departmentId) {
      return res.status(400).json({ message: 'title and departmentId are required' });
    }

    const request = await Request.create({
      title,
      description,
      category,
      priority,
      departmentId,
      createdBy,
      routingMode,
      targetUserIds: routingMode === 'SPECIFIC_USERS' ? targetUserIds : [],
    });

    // Let the Global Notification Engine resolve targets, save notifications, and emit real-time events
    const targets = await notificationEngine.dispatch({
      type: 'REQUEST_CREATED',
      request,
      actor,
      title: `New ${priority.toUpperCase()} Request: ${title}`,
      body: `${actor.name} opened a ${category} request.`,
    });

    // Persist audit trail on the request so we can inspect who received it & why
    request.resolvedRecipients = targets.map((t) => ({
      userId: t.user._id,
      reason: t.reason,
    }));
    await request.save();

    const populated = await Request.findById(request._id)
      .populate('departmentId', 'name code')
      .populate('createdBy', 'name email avatarColor role')
      .populate('resolvedRecipients.userId', 'name email avatarColor')
      .lean();

    // Sync the request list in real time for the target department & creator
    notificationEngine.emitRequestSync('request:created', populated);

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/requests/:id/status - Update request status in real time
router.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const actor = req.user;
    const validStatuses = ['open', 'in_progress', 'resolved', 'closed'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const request = await Request.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );

    if (!request) {
      return res.status(404).json({ message: 'Request not found' });
    }

    if (actor) {
      await notificationEngine.dispatch({
        type: 'REQUEST_UPDATED',
        request,
        actor,
        title: `Request Status -> ${status.replace('_', ' ').toUpperCase()}`,
        body: `${actor.name} changed "${request.title}" to ${status}.`,
      });
    }

    const populated = await Request.findById(request._id)
      .populate('departmentId', 'name code')
      .populate('createdBy', 'name email avatarColor role')
      .populate('resolvedRecipients.userId', 'name email avatarColor')
      .lean();

    // Emit to request chat room + department room
    getIO().to(requestRoom(request._id)).emit('request:updated', populated);
    notificationEngine.emitRequestSync('request:updated', populated);

    res.json(populated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
