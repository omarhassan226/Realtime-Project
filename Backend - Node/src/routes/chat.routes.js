const express = require('express');
const Message = require('../models/Message');
const Request = require('../models/Request');
const { getIO } = require('../realtime/socketServer');
const { requestRoom } = require('../realtime/roomManager');
const notificationEngine = require('../services/notificationEngine');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// GET /api/chat/:requestId - Fetch message history for a request
router.get('/:requestId', async (req, res, next) => {
  try {
    const messages = await Message.find({ requestId: req.params.requestId })
      .populate('senderId', 'name avatarColor role')
      .sort({ createdAt: 1 })
      .lean();

    res.json(messages);
  } catch (err) {
    next(err);
  }
});

// POST /api/chat/:requestId - Send a live chat message as the authenticated user
router.post('/:requestId', async (req, res, next) => {
  try {
    const { text } = req.body;
    const { requestId } = req.params;
    const sender = req.user;

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'text is required' });
    }

    const request = await Request.findById(requestId).lean();
    if (!request) return res.status(404).json({ message: 'Request not found' });

    const created = await Message.create({
      requestId,
      senderId: sender._id,
      text: text.trim(),
    });

    const populated = await Message.findById(created._id)
      .populate('senderId', 'name avatarColor role')
      .lean();

    // 1. Broadcast live chat message to everyone inside this request's room
    getIO().to(requestRoom(requestId)).emit('chat:message', populated);

    // 2. Ask the Global Notification Engine to notify participants who aren't viewing this chat
    await notificationEngine.dispatch({
      type: 'NEW_CHAT_MESSAGE',
      request,
      actor: sender,
      title: `New message on "${request.title}"`,
      body: `${sender.name}: ${text.trim().slice(0, 80)}`,
    });

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
