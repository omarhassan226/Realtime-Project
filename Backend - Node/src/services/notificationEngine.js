const User = require('../models/User');
const Notification = require('../models/Notification');
const { getIO } = require('../realtime/socketServer');
const { userRoom, departmentRoom, requestRoom } = require('../realtime/roomManager');
const presenceStore = require('../realtime/presenceStore');

/**
 * Global Notification Engine
 * --------------------------
 * Single source of truth for deciding WHO receives notifications and
 * dispatching them both to MongoDB (persistence) and Socket.IO (real-time).
 */
class NotificationEngine {
  /**
   * Resolves target recipients automatically based on routingMode + user settings.
   * Returns an array of { user, reason }.
   */
  async resolveRecipients({ request, actorId, type }) {
    const actorStr = String(actorId);
    const deptId = String(request.departmentId._id || request.departmentId);

    // For live chat messages, notify request participants (creator + resolvedRecipients)
    // unless they are currently active inside that request's chat room or disabled chat alerts.
    if (type === 'NEW_CHAT_MESSAGE') {
      const candidateIds = new Set();
      if (request.createdBy) {
        candidateIds.add(String(request.createdBy._id || request.createdBy));
      }
      for (const rec of request.resolvedRecipients || []) {
        if (rec.userId) {
          candidateIds.add(String(rec.userId._id || rec.userId));
        }
      }
      candidateIds.delete(actorStr);

      if (candidateIds.size === 0) return [];

      const users = await User.find({ _id: { $in: Array.from(candidateIds) } }).lean();
      const io = getIO();
      const roomSockets = io.sockets.adapter.rooms.get(requestRoom(request._id)) || new Set();

      const resolved = [];
      for (const u of users) {
        if (u.notificationSettings?.notifyOnChatMessages === false) {
          continue;
        }
        // Smart suppression: if ALL of this user's active sockets are already in the chat room,
        // they see the message live in chat, so skip creating a redundant notification.
        const userSockets = presenceStore.getUserSocketIds(u._id);
        const isViewingChat =
          userSockets.length > 0 && userSockets.every((sid) => roomSockets.has(sid));

        if (!isViewingChat) {
          resolved.push({
            user: u,
            reason: 'Chat participant not currently viewing request room',
          });
        }
      }
      return resolved;
    }

    // For REQUEST_CREATED / REQUEST_UPDATED:
    // Fetch all users in the target department
    const deptUsers = await User.find({ departmentId: deptId }).lean();

    if (request.routingMode === 'ALL_DEPARTMENT') {
      return deptUsers
        .filter((u) => String(u._id) !== actorStr)
        .map((u) => ({
          user: u,
          reason: 'ALL_DEPARTMENT: Broadcast to all department members',
        }));
    }

    if (request.routingMode === 'SPECIFIC_USERS') {
      const targetSet = new Set((request.targetUserIds || []).map((id) => String(id)));
      return deptUsers
        .filter((u) => String(u._id) !== actorStr && targetSet.has(String(u._id)))
        .map((u) => ({
          user: u,
          reason: 'SPECIFIC_USERS: Explicitly selected on request',
        }));
    }

    // Default / Smart Mode: 'BY_SETTINGS'
    // Evaluates each user's notificationSettings automatically!
    const isHighPriority = ['high', 'urgent'].includes(request.priority);
    const resolved = [];

    for (const u of deptUsers) {
      if (String(u._id) === actorStr) continue;

      const prefs = u.notificationSettings || {};
      const subscribed = prefs.subscribedCategories || [];

      if (prefs.receiveUrgentOnly) {
        if (isHighPriority) {
          resolved.push({
            user: u,
            reason: `BY_SETTINGS: Urgent-only user matched priority "${request.priority}"`,
          });
        }
        continue;
      }

      if (subscribed.includes(request.category)) {
        resolved.push({
          user: u,
          reason: `BY_SETTINGS: Subscribed to category "${request.category}"`,
        });
        continue;
      }

      if (u.role === 'manager' && prefs.receiveAllDeptRequests !== false) {
        resolved.push({
          user: u,
          reason: 'BY_SETTINGS: Department manager auto-subscription',
        });
        continue;
      }

      if (prefs.receiveAllDeptRequests) {
        resolved.push({
          user: u,
          reason: 'BY_SETTINGS: General department requests enabled',
        });
      }
    }

    return resolved;
  }

  /**
   * Main global entry point: resolves recipients, persists notifications,
   * and emits real-time Socket.IO events to each recipient's personal room.
   */
  async dispatch({ type, request, actor, title, body }) {
    const actorId = actor._id || actor;
    const deptId = request.departmentId._id || request.departmentId;

    const targets = await this.resolveRecipients({ request, actorId, type });

    let savedNotifications = [];
    if (targets.length > 0) {
      const docs = targets.map(({ user, reason }) => ({
        recipientId: user._id,
        actorId,
        requestId: request._id,
        departmentId: deptId,
        type,
        title,
        body,
        routingReason: reason,
      }));

      savedNotifications = await Notification.insertMany(docs);
    }

    const io = getIO();

    // Emit real-time notification to each targeted user's personal room
    for (let i = 0; i < savedNotifications.length; i++) {
      const notif = savedNotifications[i].toObject();
      const recipientId = String(notif.recipientId);
      const unreadCount = await Notification.countDocuments({
        recipientId,
        isRead: false,
      });

      io.to(userRoom(recipientId)).emit('notification:new', {
        notification: {
          ...notif,
          actorName: actor.name || 'System',
        },
        unreadCount,
      });
    }

    // Emit an educational trace event so the UI's "Global Engine Inspector"
    // can visualize the exact routing decision in real time.
    io.emit('engine:trace', {
      timestamp: new Date().toISOString(),
      type,
      requestId: String(request._id),
      requestTitle: request.title,
      routingMode: request.routingMode,
      departmentId: String(deptId),
      actorName: actor.name || 'User',
      resolvedTargets: targets.map((t) => ({
        userId: String(t.user._id),
        userName: t.user.name,
        online: presenceStore.isOnline(t.user._id),
        reason: t.reason,
      })),
    });

    return targets;
  }

  /**
   * Broadcasts request list/status changes to the target department room
   * and the creator's personal room so dashboards stay synced in real time.
   */
  emitRequestSync(eventName, populatedRequest) {
    const io = getIO();
    const deptId = String(populatedRequest.departmentId._id || populatedRequest.departmentId);
    const creatorId = String(populatedRequest.createdBy._id || populatedRequest.createdBy);

    io.to(departmentRoom(deptId))
      .to(userRoom(creatorId))
      .emit(eventName, populatedRequest);
  }
}

module.exports = new NotificationEngine();
