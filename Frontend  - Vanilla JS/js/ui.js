// Pure DOM rendering helpers

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderRequestsList(container, requests, selectedId, onSelect) {
  if (!requests.length) {
    container.innerHTML = '<div class="empty-state">No requests found.</div>';
    return;
  }

  container.innerHTML = requests
    .map((req) => {
      const active = req._id === selectedId ? 'active' : '';
      const deptCode = req.departmentId?.code || 'DEPT';
      const recipientsCount = req.resolvedRecipients?.length || 0;
      const priorityClass =
        req.priority === 'urgent'
          ? 'badge-danger'
          : req.priority === 'high'
          ? 'badge-warning'
          : 'badge-muted';

      return `
        <div class="request-card ${active}" data-id="${req._id}">
          <div class="request-card-top">
            <span class="badge badge-info">${escapeHtml(deptCode)}</span>
            <span class="badge ${priorityClass}">${escapeHtml(req.priority)}</span>
          </div>
          <div class="request-card-title">${escapeHtml(req.title)}</div>
          <div class="request-card-meta">
            <span>${escapeHtml(req.routingMode)} (${recipientsCount} notified)</span>
            <span>${escapeHtml(req.status)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('.request-card').forEach((el) => {
    el.addEventListener('click', () => onSelect(el.dataset.id));
  });
}

export function renderNotifications(container, badgeEl, notifications, unreadCount, onClickNotif) {
  if (unreadCount > 0) {
    badgeEl.textContent = unreadCount;
    badgeEl.classList.remove('hidden');
  } else {
    badgeEl.classList.add('hidden');
  }

  if (!notifications.length) {
    container.innerHTML = '<div class="empty-state">No notifications yet.</div>';
    return;
  }

  container.innerHTML = notifications
    .map(
      (n) => `
      <div class="notif-item ${n.isRead ? '' : 'unread'}" data-id="${n._id}" data-req="${n.requestId}">
        <div><strong>${escapeHtml(n.title)}</strong></div>
        <div class="muted-text">${escapeHtml(n.body)}</div>
        ${n.routingReason ? `<div class="notif-reason">↳ ${escapeHtml(n.routingReason)}</div>` : ''}
      </div>
    `
    )
    .join('');

  container.querySelectorAll('.notif-item').forEach((el) => {
    el.addEventListener('click', () => onClickNotif(el.dataset.id, el.dataset.req));
  });
}

export function renderChatMessages(container, messages, currentUserId) {
  if (!messages.length) {
    container.innerHTML =
      '<div class="empty-state">No messages yet. Start the live conversation!</div>';
    return;
  }

  container.innerHTML = messages
    .map((m) => {
      const senderId = m.senderId?._id || m.senderId;
      const isMine = String(senderId) === String(currentUserId);
      const time = new Date(m.createdAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `
        <div class="chat-msg ${isMine ? 'mine' : ''}">
          <div class="chat-msg-meta">${escapeHtml(m.senderId?.name || 'User')} · ${time}</div>
          <div>${escapeHtml(m.text)}</div>
        </div>
      `;
    })
    .join('');

  container.scrollTop = container.scrollHeight;
}

export function appendChatMessage(container, msg, currentUserId) {
  const empty = container.querySelector('.empty-state');
  if (empty) empty.remove();

  const senderId = msg.senderId?._id || msg.senderId;
  const isMine = String(senderId) === String(currentUserId);
  const time = new Date(msg.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const div = document.createElement('div');
  div.className = `chat-msg ${isMine ? 'mine' : ''}`;
  div.innerHTML = `
    <div class="chat-msg-meta">${escapeHtml(msg.senderId?.name || 'User')} · ${time}</div>
    <div>${escapeHtml(msg.text)}</div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

export function renderPresence(container, users, onlineUserIds) {
  const onlineSet = new Set(onlineUserIds.map(String));
  container.innerHTML = users
    .map((u) => {
      const isOnline = onlineSet.has(String(u._id));
      const deptCode = u.departmentId?.code || '';
      return `
        <span class="presence-pill">
          <span class="dot ${isOnline ? 'online' : ''}"></span>
          <span>${escapeHtml(u.name.split(' (')[0])} (${escapeHtml(deptCode)})</span>
        </span>
      `;
    })
    .join('');
}

export function logInspector(container, category, title, detail = '') {
  const div = document.createElement('div');
  div.className = `log-entry ${category}`;
  const time = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  div.innerHTML = `
    <div><strong>[${time}] ${escapeHtml(title)}</strong></div>
    ${detail ? `<div class="muted-text">${escapeHtml(detail)}</div>` : ''}
  `;
  container.prepend(div);
}

export function showToast(container, title, body) {
  const div = document.createElement('div');
  div.className = 'toast';
  div.innerHTML = `
    <div><strong>🔔 ${escapeHtml(title)}</strong></div>
    <div class="muted-text">${escapeHtml(body)}</div>
  `;
  container.appendChild(div);
  setTimeout(() => div.remove(), 4500);
}
