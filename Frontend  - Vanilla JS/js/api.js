// Base URL works both when served by Express (port 5000) or opened via Live Server
const API_BASE =
  window.location.port === '5000' ? '/api' : 'http://localhost:5000/api';

export function getToken() {
  return localStorage.getItem('authToken') || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('authToken', token);
  } else {
    localStorage.removeItem('authToken');
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  // Auth
  login: (email, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (payload) =>
    request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () => request('/auth/me'),

  // Departments & Users
  getDepartments: () => request('/departments'),
  getUsers: (departmentId = '') =>
    request(`/users${departmentId ? `?departmentId=${departmentId}` : ''}`),
  updateUserSettings: (userId, settings) =>
    request(`/users/${userId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
  updateUserRole: (userId, role, departmentId) =>
    request(`/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, departmentId }),
    }),

  // Requests
  getRequests: (departmentId = '') =>
    request(`/requests${departmentId ? `?departmentId=${departmentId}` : ''}`),
  getRequestById: (id) => request(`/requests/${id}`),
  createRequest: (payload) =>
    request('/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRequestStatus: (id, status) =>
    request(`/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // Notifications
  getNotifications: () => request('/notifications'),
  markNotificationRead: (id) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request('/notifications/read-all', { method: 'PATCH' }),

  // Live Chat
  getChatMessages: (requestId) => request(`/chat/${requestId}`),
  sendChatMessage: (requestId, text) =>
    request(`/chat/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
};
