// Modular Socket.IO client manager with JWT authentication

const SOCKET_URL =
  window.location.port === '5000' ? window.location.origin : 'http://localhost:5000';

class SocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
  }

  connect(token) {
    this.disconnect();

    this.socket = window.io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    for (const [event, handlers] of this.listeners.entries()) {
      for (const fn of handlers) {
        this.socket.on(event, fn);
      }
    }
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    if (this.socket) {
      this.socket.on(event, handler);
    }
  }

  joinRequest(requestId) {
    if (this.socket && requestId) {
      this.socket.emit('request:join', { requestId });
    }
  }

  leaveRequest(requestId) {
    if (this.socket && requestId) {
      this.socket.emit('request:leave', { requestId });
    }
  }

  sendTyping(requestId, isTyping) {
    if (this.socket && requestId) {
      this.socket.emit('chat:typing', { requestId, isTyping });
    }
  }
}

export const socketClient = new SocketClient();
