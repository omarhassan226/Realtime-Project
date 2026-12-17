// Centralized Socket.IO room naming conventions.
// Every emitter and listener uses these helpers to avoid mismatched room names.

const userRoom = (userId) => `user:${String(userId)}`;
const departmentRoom = (departmentId) => `dept:${String(departmentId)}`;
const requestRoom = (requestId) => `request:${String(requestId)}`;

module.exports = {
  userRoom,
  departmentRoom,
  requestRoom,
};
