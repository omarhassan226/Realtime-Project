import { api, getToken, setToken } from './api.js';
import { socketClient } from './socketClient.js';
import { buttonLoader } from './buttonLoader.js';
import {
  escapeHtml,
  renderRequestsList,
  renderNotifications,
  renderChatMessages,
  appendChatMessage,
  renderPresence,
  logInspector,
  showToast,
} from './ui.js';

const state = {
  departments: [],
  users: [],
  requests: [],
  notifications: [],
  unreadCount: 0,
  onlineUserIds: [],
  currentUser: null,
  selectedRequest: null,
  typingTimeout: null,
  socketInitialized: false,
};

const els = {
  // Auth
  authView: document.getElementById('authView'),
  appView: document.getElementById('appView'),
  tabLoginBtn: document.getElementById('tabLoginBtn'),
  tabRegisterBtn: document.getElementById('tabRegisterBtn'),
  authError: document.getElementById('authError'),
  loginForm: document.getElementById('loginForm'),
  loginEmail: document.getElementById('loginEmail'),
  loginPassword: document.getElementById('loginPassword'),
  registerForm: document.getElementById('registerForm'),
  regName: document.getElementById('regName'),
  regEmail: document.getElementById('regEmail'),
  regPassword: document.getElementById('regPassword'),
  regDept: document.getElementById('regDept'),
  regRole: document.getElementById('regRole'),

  // Topbar
  socketStatusBadge: document.getElementById('socketStatusBadge'),
  currentUserName: document.getElementById('currentUserName'),
  currentUserRole: document.getElementById('currentUserRole'),
  currentUserDept: document.getElementById('currentUserDept'),
  openRolesBtn: document.getElementById('openRolesBtn'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  logoutBtn: document.getElementById('logoutBtn'),

  // Notifications
  notifBellBtn: document.getElementById('notifBellBtn'),
  notifBadge: document.getElementById('notifBadge'),
  notifDropdown: document.getElementById('notifDropdown'),
  notifList: document.getElementById('notifList'),
  markAllReadBtn: document.getElementById('markAllReadBtn'),

  // Requests
  createRequestForm: document.getElementById('createRequestForm'),
  reqTitle: document.getElementById('reqTitle'),
  reqDept: document.getElementById('reqDept'),
  reqCategory: document.getElementById('reqCategory'),
  reqPriority: document.getElementById('reqPriority'),
  reqRoutingMode: document.getElementById('reqRoutingMode'),
  specificUsersBox: document.getElementById('specificUsersBox'),
  specificUsersList: document.getElementById('specificUsersList'),
  reqDesc: document.getElementById('reqDesc'),
  filterDeptSelect: document.getElementById('filterDeptSelect'),
  requestsList: document.getElementById('requestsList'),

  // Detail & Chat
  noRequestSelected: document.getElementById('noRequestSelected'),
  requestDetailView: document.getElementById('requestDetailView'),
  detailDeptBadge: document.getElementById('detailDeptBadge'),
  detailPriorityBadge: document.getElementById('detailPriorityBadge'),
  detailRoutingBadge: document.getElementById('detailRoutingBadge'),
  detailTitle: document.getElementById('detailTitle'),
  detailDesc: document.getElementById('detailDesc'),
  detailStatusSelect: document.getElementById('detailStatusSelect'),
  detailRecipients: document.getElementById('detailRecipients'),
  chatRoomLabel: document.getElementById('chatRoomLabel'),
  chatMessages: document.getElementById('chatMessages'),
  typingIndicator: document.getElementById('typingIndicator'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),

  // Inspector
  presenceList: document.getElementById('presenceList'),
  inspectorLog: document.getElementById('inspectorLog'),
  clearInspectorBtn: document.getElementById('clearInspectorBtn'),

  // Settings Modal
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  settingsUserName: document.getElementById('settingsUserName'),
  settingsForm: document.getElementById('settingsForm'),
  prefAllDept: document.getElementById('prefAllDept'),
  prefUrgentOnly: document.getElementById('prefUrgentOnly'),
  prefChatNotify: document.getElementById('prefChatNotify'),
  prefCategoriesBox: document.getElementById('prefCategoriesBox'),

  // Roles Modal
  rolesModal: document.getElementById('rolesModal'),
  closeRolesBtn: document.getElementById('closeRolesBtn'),
  rolesList: document.getElementById('rolesList'),

  toastContainer: document.getElementById('toastContainer'),
};

async function init() {
  bindAuthEvents();
  bindUIEvents();

  // Always load departments so Register form has them ready
  state.departments = await api.getDepartments();
  populateDepartmentSelects();

  const token = getToken();
  if (token) {
    try {
      const { user } = await api.getMe();
      await enterApp(user, token);
      return;
    } catch {
      setToken('');
    }
  }

  showAuthScreen();
}

function showAuthScreen() {
  socketClient.disconnect();
  state.currentUser = null;
  els.appView.classList.add('hidden');
  els.authView.classList.remove('hidden');
}

async function enterApp(user, token) {
  state.currentUser = user;
  setToken(token);

  els.authView.classList.add('hidden');
  els.appView.classList.remove('hidden');

  renderCurrentUserHeader();

  if (!state.socketInitialized) {
    registerSocketHandlers();
    state.socketInitialized = true;
  }
  socketClient.connect(token);

  const [departments, users] = await Promise.all([
    api.getDepartments(),
    api.getUsers(),
  ]);
  state.departments = departments;
  state.users = users;
  populateDepartmentSelects();

  await Promise.all([loadNotifications(), loadRequests()]);
}

function renderCurrentUserHeader() {
  const u = state.currentUser;
  if (!u) return;
  els.currentUserName.textContent = u.name;
  els.currentUserRole.textContent = u.role.toUpperCase();
  els.currentUserDept.textContent = u.departmentId?.code || 'DEPT';

  const canManageRoles = u.role === 'admin' || u.role === 'manager';
  els.openRolesBtn.classList.toggle('hidden', !canManageRoles);
}

function populateDepartmentSelects() {
  const options = state.departments
    .map((d) => `<option value="${d._id}">${escapeHtml(d.name)} (${escapeHtml(d.code)})</option>`)
    .join('');
  els.regDept.innerHTML = options;
  els.reqDept.innerHTML = options;
  els.filterDeptSelect.innerHTML = `<option value="">All Departments</option>${options}`;
  updateSpecificUsersChecklist();
}

function updateSpecificUsersChecklist() {
  const deptId = els.reqDept.value;
  const dept = state.departments.find((d) => String(d._id) === String(deptId));
  const members = dept?.members || [];

  els.specificUsersList.innerHTML = members
    .map(
      (m) => `
      <label>
        <input type="checkbox" value="${m._id}" />
        <span>${escapeHtml(m.name)} (${escapeHtml(m.role)})</span>
      </label>
    `
    )
    .join('');
}

async function loadRequests() {
  const deptFilter = els.filterDeptSelect.value;
  state.requests = await api.getRequests(deptFilter);
  renderRequestsList(
    els.requestsList,
    state.requests,
    state.selectedRequest?._id,
    selectRequest
  );
}

async function loadNotifications() {
  const data = await api.getNotifications();
  state.notifications = data.notifications;
  state.unreadCount = data.unreadCount;
  renderNotifications(
    els.notifList,
    els.notifBadge,
    state.notifications,
    state.unreadCount,
    handleNotificationClick
  );
}

async function selectRequest(requestId) {
  if (state.selectedRequest && state.selectedRequest._id !== requestId) {
    socketClient.leaveRequest(state.selectedRequest._id);
  }

  const req = await api.getRequestById(requestId);
  state.selectedRequest = req;

  els.noRequestSelected.classList.add('hidden');
  els.requestDetailView.classList.remove('hidden');

  els.detailDeptBadge.textContent = req.departmentId?.code || 'DEPT';
  els.detailPriorityBadge.textContent = req.priority;
  els.detailRoutingBadge.textContent = req.routingMode;
  els.detailTitle.textContent = req.title;
  els.detailDesc.textContent = req.description || 'No description provided.';
  els.detailStatusSelect.value = req.status;
  els.chatRoomLabel.textContent = `room: request:${req._id.slice(-6)}`;

  const recipients = req.resolvedRecipients || [];
  els.detailRecipients.innerHTML = recipients.length
    ? recipients
        .map(
          (r) =>
            `<span class="recipient-chip" title="${escapeHtml(r.reason)}">${escapeHtml(
              r.userId?.name || 'User'
            )} — <em>${escapeHtml(r.reason)}</em></span>`
        )
        .join('')
    : '<span class="muted-text">No external recipients matched.</span>';

  renderRequestsList(els.requestsList, state.requests, req._id, selectRequest);

  socketClient.joinRequest(req._id);
  const messages = await api.getChatMessages(req._id);
  renderChatMessages(els.chatMessages, messages, state.currentUser._id);
  els.typingIndicator.classList.add('hidden');
}

async function handleNotificationClick(notifId, requestId) {
  const res = await api.markNotificationRead(notifId);
  state.unreadCount = res.unreadCount;
  const target = state.notifications.find((n) => n._id === notifId);
  if (target) target.isRead = true;

  renderNotifications(
    els.notifList,
    els.notifBadge,
    state.notifications,
    state.unreadCount,
    handleNotificationClick
  );
  els.notifDropdown.classList.add('hidden');
  if (requestId) {
    await selectRequest(requestId);
  }
}

function registerSocketHandlers() {
  socketClient.on('connect', () => {
    els.socketStatusBadge.textContent = 'Connected';
    els.socketStatusBadge.className = 'badge badge-success';
  });

  socketClient.on('disconnect', () => {
    els.socketStatusBadge.textContent = 'Disconnected';
    els.socketStatusBadge.className = 'badge badge-danger';
  });

  socketClient.on('socket:ready', (payload) => {
    state.onlineUserIds = payload.onlineUserIds || [];
    renderPresence(els.presenceList, state.users, state.onlineUserIds);
    logInspector(
      els.inspectorLog,
      'trace',
      'socket:ready (JWT Verified)',
      `Joined rooms: ${payload.rooms.join(', ')}`
    );
  });

  socketClient.on('presence:update', (payload) => {
    state.onlineUserIds = payload.onlineUserIds || [];
    renderPresence(els.presenceList, state.users, state.onlineUserIds);
    logInspector(
      els.inspectorLog,
      'trace',
      `presence:update (${payload.status})`,
      `Online users: ${state.onlineUserIds.length}`
    );
  });

  socketClient.on('notification:new', ({ notification, unreadCount }) => {
    state.notifications.unshift(notification);
    state.unreadCount = unreadCount;
    renderNotifications(
      els.notifList,
      els.notifBadge,
      state.notifications,
      state.unreadCount,
      handleNotificationClick
    );
    showToast(els.toastContainer, notification.title, notification.body);
    logInspector(
      els.inspectorLog,
      'notif',
      `notification:new (${notification.type})`,
      notification.routingReason
    );
  });

  socketClient.on('engine:trace', (trace) => {
    const names = trace.resolvedTargets
      .map((t) => `${t.userName} (${t.online ? 'online' : 'offline'})`)
      .join(', ');
    logInspector(
      els.inspectorLog,
      'trace',
      `Engine [${trace.routingMode}] → ${trace.resolvedTargets.length} target(s)`,
      names || '0 targets resolved'
    );
  });

  socketClient.on('request:created', (req) => {
    const exists = state.requests.some((r) => r._id === req._id);
    if (!exists) {
      state.requests.unshift(req);
      renderRequestsList(
        els.requestsList,
        state.requests,
        state.selectedRequest?._id,
        selectRequest
      );
    }
  });

  socketClient.on('request:updated', (req) => {
    const idx = state.requests.findIndex((r) => r._id === req._id);
    if (idx !== -1) state.requests[idx] = req;
    renderRequestsList(
      els.requestsList,
      state.requests,
      state.selectedRequest?._id,
      selectRequest
    );
    if (state.selectedRequest?._id === req._id) {
      state.selectedRequest = req;
      els.detailStatusSelect.value = req.status;
    }
  });

  socketClient.on('chat:message', (msg) => {
    if (state.selectedRequest && String(msg.requestId) === String(state.selectedRequest._id)) {
      appendChatMessage(els.chatMessages, msg, state.currentUser._id);
      els.typingIndicator.classList.add('hidden');
    }
    logInspector(
      els.inspectorLog,
      'chat',
      `chat:message from ${msg.senderId?.name || 'User'}`,
      msg.text
    );
  });

  socketClient.on('chat:typing', ({ requestId, userName, isTyping }) => {
    if (!state.selectedRequest || String(requestId) !== String(state.selectedRequest._id)) {
      return;
    }
    if (isTyping) {
      els.typingIndicator.textContent = `${userName} is typing...`;
      els.typingIndicator.classList.remove('hidden');
    } else {
      els.typingIndicator.classList.add('hidden');
    }
  });
}

function showAuthError(msg) {
  if (!msg) {
    els.authError.classList.add('hidden');
    els.authError.textContent = '';
    return;
  }
  els.authError.textContent = msg;
  els.authError.classList.remove('hidden');
}

function bindAuthEvents() {
  els.tabLoginBtn.addEventListener('click', () => {
    els.tabLoginBtn.classList.add('active');
    els.tabRegisterBtn.classList.remove('active');
    els.loginForm.classList.remove('hidden');
    els.registerForm.classList.add('hidden');
    showAuthError('');
  });

  els.tabRegisterBtn.addEventListener('click', () => {
    els.tabRegisterBtn.classList.add('active');
    els.tabLoginBtn.classList.remove('active');
    els.registerForm.classList.remove('hidden');
    els.loginForm.classList.add('hidden');
    showAuthError('');
  });

  document.querySelectorAll('[data-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.loginEmail.value = btn.dataset.demo;
      els.loginPassword.value = '123456';
    });
  });

  els.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    const btn = els.loginForm.querySelector('button[type="submit"]');
    try {
      await buttonLoader.run(
        btn,
        async () => {
          const { token, user } = await api.login(
            els.loginEmail.value.trim(),
            els.loginPassword.value
          );
          await enterApp(user, token);
        },
        'Signing in...'
      );
    } catch (err) {
      showAuthError(err.message);
    }
  });

  els.registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthError('');
    const btn = els.registerForm.querySelector('button[type="submit"]');
    try {
      await buttonLoader.run(
        btn,
        async () => {
          const { token, user } = await api.register({
            name: els.regName.value.trim(),
            email: els.regEmail.value.trim(),
            password: els.regPassword.value,
            departmentId: els.regDept.value,
            role: els.regRole.value,
          });
          els.registerForm.reset();
          await enterApp(user, token);
        },
        'Creating account...'
      );
    } catch (err) {
      showAuthError(err.message);
    }
  });

  els.logoutBtn.addEventListener('click', () => {
    setToken('');
    state.selectedRequest = null;
    els.requestDetailView.classList.add('hidden');
    els.noRequestSelected.classList.remove('hidden');
    showAuthScreen();
  });
}

function renderRolesModal() {
  const deptOptions = (selectedId) =>
    state.departments
      .map(
        (d) =>
          `<option value="${d._id}" ${
            String(d._id) === String(selectedId) ? 'selected' : ''
          }>${escapeHtml(d.code)}</option>`
      )
      .join('');

  els.rolesList.innerHTML = state.users
    .map((u) => {
      const deptId = u.departmentId?._id || u.departmentId;
      return `
        <div class="role-row" data-user="${u._id}">
          <div>
            <strong>${escapeHtml(u.name)}</strong>
            <div class="muted-text">${escapeHtml(u.email)}</div>
          </div>
          <select class="role-select">
            <option value="member" ${u.role === 'member' ? 'selected' : ''}>Member</option>
            <option value="manager" ${u.role === 'manager' ? 'selected' : ''}>Manager</option>
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
          </select>
          <select class="dept-select">
            ${deptOptions(deptId)}
          </select>
        </div>
      `;
    })
    .join('');

  els.rolesList.querySelectorAll('.role-row').forEach((row) => {
    const userId = row.dataset.user;
    const roleSelect = row.querySelector('.role-select');
    const deptSelect = row.querySelector('.dept-select');

    const handleChange = async () => {
      try {
        const updated = await api.updateUserRole(
          userId,
          roleSelect.value,
          deptSelect.value
        );
        const idx = state.users.findIndex((u) => u._id === updated._id);
        if (idx !== -1) state.users[idx] = updated;
        if (String(state.currentUser._id) === String(updated._id)) {
          state.currentUser = updated;
          renderCurrentUserHeader();
        }
        state.departments = await api.getDepartments();
        updateSpecificUsersChecklist();
        showToast(els.toastContainer, 'Role Updated', `${updated.name} → ${updated.role.toUpperCase()}`);
      } catch (err) {
        showToast(els.toastContainer, 'Permission Denied', err.message);
      }
    };

    roleSelect.addEventListener('change', handleChange);
    deptSelect.addEventListener('change', handleChange);
  });
}

function bindUIEvents() {
  els.reqDept.addEventListener('change', updateSpecificUsersChecklist);

  els.reqRoutingMode.addEventListener('change', (e) => {
    els.specificUsersBox.classList.toggle('hidden', e.target.value !== 'SPECIFIC_USERS');
  });

  els.filterDeptSelect.addEventListener('change', loadRequests);

  els.notifBellBtn.addEventListener('click', () => {
    els.notifDropdown.classList.toggle('hidden');
  });

  els.markAllReadBtn.addEventListener('click', async () => {
    await buttonLoader.run(els.markAllReadBtn, async () => {
      await api.markAllNotificationsRead();
      state.notifications.forEach((n) => (n.isRead = true));
      state.unreadCount = 0;
      renderNotifications(
        els.notifList,
        els.notifBadge,
        state.notifications,
        0,
        handleNotificationClick
      );
    });
  });

  els.createRequestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = els.createRequestForm.querySelector('button[type="submit"]');
    const routingMode = els.reqRoutingMode.value;
    const targetUserIds =
      routingMode === 'SPECIFIC_USERS'
        ? Array.from(els.specificUsersList.querySelectorAll('input:checked')).map((i) => i.value)
        : [];

    await buttonLoader.run(
      btn,
      async () => {
        const created = await api.createRequest({
          title: els.reqTitle.value.trim(),
          description: els.reqDesc.value.trim(),
          departmentId: els.reqDept.value,
          category: els.reqCategory.value,
          priority: els.reqPriority.value,
          routingMode,
          targetUserIds,
        });

        els.createRequestForm.reset();
        els.specificUsersBox.classList.add('hidden');
        await loadRequests();
        await selectRequest(created._id);
      },
      'Dispatching...'
    );
  });

  els.detailStatusSelect.addEventListener('change', async (e) => {
    if (!state.selectedRequest) return;
    await api.updateRequestStatus(state.selectedRequest._id, e.target.value);
  });

  els.chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.selectedRequest) return;
    const text = els.chatInput.value.trim();
    if (!text) return;
    const btn = els.chatForm.querySelector('button[type="submit"]');
    els.chatInput.value = '';
    socketClient.sendTyping(state.selectedRequest._id, false);
    await buttonLoader.run(btn, () => api.sendChatMessage(state.selectedRequest._id, text));
  });

  els.chatInput.addEventListener('input', () => {
    if (!state.selectedRequest) return;
    socketClient.sendTyping(state.selectedRequest._id, true);
    clearTimeout(state.typingTimeout);
    state.typingTimeout = setTimeout(() => {
      socketClient.sendTyping(state.selectedRequest._id, false);
    }, 1200);
  });

  els.clearInspectorBtn.addEventListener('click', () => {
    els.inspectorLog.innerHTML = '';
  });

  // Settings Modal
  els.openSettingsBtn.addEventListener('click', () => {
    const user = state.currentUser;
    if (!user) return;
    const prefs = user.notificationSettings || {};
    els.settingsUserName.textContent = user.name;
    els.prefAllDept.checked = Boolean(prefs.receiveAllDeptRequests);
    els.prefUrgentOnly.checked = Boolean(prefs.receiveUrgentOnly);
    els.prefChatNotify.checked = prefs.notifyOnChatMessages !== false;

    const subs = new Set(prefs.subscribedCategories || []);
    els.prefCategoriesBox.querySelectorAll('input').forEach((cb) => {
      cb.checked = subs.has(cb.value);
    });

    els.settingsModal.classList.remove('hidden');
  });

  els.closeSettingsBtn.addEventListener('click', () => {
    els.settingsModal.classList.add('hidden');
  });

  els.settingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = els.settingsForm.querySelector('button[type="submit"]');
    const subscribedCategories = Array.from(
      els.prefCategoriesBox.querySelectorAll('input:checked')
    ).map((cb) => cb.value);

    await buttonLoader.run(
      btn,
      async () => {
        const updated = await api.updateUserSettings(state.currentUser._id, {
          receiveAllDeptRequests: els.prefAllDept.checked,
          receiveUrgentOnly: els.prefUrgentOnly.checked,
          notifyOnChatMessages: els.prefChatNotify.checked,
          subscribedCategories,
        });

        state.currentUser = updated;
        const idx = state.users.findIndex((u) => u._id === updated._id);
        if (idx !== -1) state.users[idx] = updated;
        els.settingsModal.classList.add('hidden');
        showToast(
          els.toastContainer,
          'Settings Saved',
          'BY_SETTINGS routing will use your updated preferences.'
        );
      },
      'Saving...'
    );
  });

  // Roles Modal
  els.openRolesBtn.addEventListener('click', async () => {
    state.users = await api.getUsers();
    renderRolesModal();
    els.rolesModal.classList.remove('hidden');
  });

  els.closeRolesBtn.addEventListener('click', () => {
    els.rolesModal.classList.add('hidden');
  });
}

init().catch((err) => {
  console.error('Failed to initialize app:', err);
  alert('Failed to connect to backend: ' + err.message);
});
