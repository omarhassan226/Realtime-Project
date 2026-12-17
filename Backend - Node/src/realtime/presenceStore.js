// In-memory store tracking active Socket.IO connections per user.
// Supports multiple browser tabs/devices per userId.

const userSockets = new Map(); // Map<string, Set<string>>

function addSocket(userId, socketId) {
  const key = String(userId);
  if (!userSockets.has(key)) {
    userSockets.set(key, new Set());
  }
  userSockets.get(key).add(socketId);
  return userSockets.get(key).size;
}

function removeSocket(userId, socketId) {
  const key = String(userId);
  const sockets = userSockets.get(key);
  if (!sockets) return 0;

  sockets.delete(socketId);
  if (sockets.size === 0) {
    userSockets.delete(key);
    return 0;
  }
  return sockets.size;
}

function isOnline(userId) {
  const sockets = userSockets.get(String(userId));
  return Boolean(sockets && sockets.size > 0);
}

function getOnlineUserIds() {
  return Array.from(userSockets.keys());
}

function getUserSocketIds(userId) {
  const sockets = userSockets.get(String(userId));
  return sockets ? Array.from(sockets) : [];
}

module.exports = {
  addSocket,
  removeSocket,
  isOnline,
  getOnlineUserIds,
  getUserSocketIds,
};
