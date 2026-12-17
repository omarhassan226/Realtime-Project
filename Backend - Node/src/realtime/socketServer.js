const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { CLIENT_ORIGIN, JWT_SECRET } = require('../config/env');
const presenceStore = require('./presenceStore');
const { userRoom, departmentRoom, requestRoom } = require('./roomManager');

let ioInstance = null;

function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: CLIENT_ORIGIN,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    },
  });

  // Handshake middleware: verify JWT token and attach authenticated user
  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication error: JWT token is required'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      const user = await User.findById(decoded.sub).populate('departmentId').lean();
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: ' + err.message));
    }
  });

  ioInstance.on('connection', (socket) => {
    const user = socket.user;
    const userId = String(user._id);
    const deptId = String(user.departmentId._id || user.departmentId);

    // 1. Track presence & join global personal + department rooms
    const tabCount = presenceStore.addSocket(userId, socket.id);
    socket.join(userRoom(userId));
    socket.join(departmentRoom(deptId));

    console.log(`[Socket] Connected: ${user.name} (${socket.id}) | tabs=${tabCount}`);

    // Send initial connection ack + current online users
    socket.emit('socket:ready', {
      userId,
      rooms: [userRoom(userId), departmentRoom(deptId)],
      onlineUserIds: presenceStore.getOnlineUserIds(),
    });

    // Broadcast updated online presence to everyone
    ioInstance.emit('presence:update', {
      onlineUserIds: presenceStore.getOnlineUserIds(),
      changedUserId: userId,
      status: 'online',
    });

    // 2. Live Chat / Request Room subscriptions
    socket.on('request:join', ({ requestId }) => {
      if (!requestId) return;
      const room = requestRoom(requestId);
      socket.join(room);
      console.log(`[Socket] ${user.name} joined ${room}`);
      socket.emit('request:joined', { requestId, room });
    });

    socket.on('request:leave', ({ requestId }) => {
      if (!requestId) return;
      const room = requestRoom(requestId);
      socket.leave(room);
      console.log(`[Socket] ${user.name} left ${room}`);
    });

    // 3. Real-time typing indicator inside a request chat
    socket.on('chat:typing', ({ requestId, isTyping }) => {
      if (!requestId) return;
      socket.to(requestRoom(requestId)).emit('chat:typing', {
        requestId,
        userId,
        userName: user.name,
        isTyping: Boolean(isTyping),
      });
    });

    // 4. Disconnect cleanup
    socket.on('disconnect', () => {
      const remaining = presenceStore.removeSocket(userId, socket.id);
      console.log(`[Socket] Disconnected: ${user.name} (${socket.id}) | remaining=${remaining}`);

      if (remaining === 0) {
        ioInstance.emit('presence:update', {
          onlineUserIds: presenceStore.getOnlineUserIds(),
          changedUserId: userId,
          status: 'offline',
        });
      }
    });
  });

  return ioInstance;
}

function getIO() {
  if (!ioInstance) {
    throw new Error('Socket.IO has not been initialized yet.');
  }
  return ioInstance;
}

module.exports = {
  initSocketServer,
  getIO,
};
