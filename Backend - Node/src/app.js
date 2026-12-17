const path = require('path');
const express = require('express');
const cors = require('cors');
const { CLIENT_ORIGIN } = require('./config/env');

const authRoutes = require('./routes/auth.routes');
const departmentsRoutes = require('./routes/departments.routes');
const usersRoutes = require('./routes/users.routes');
const requestsRoutes = require('./routes/requests.routes');
const notificationsRoutes = require('./routes/notifications.routes');
const chatRoutes = require('./routes/chat.routes');

const app = express();

app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

// Serve the Vanilla JS frontend directly so the app works out-of-the-box at http://localhost:5000
const frontendDir = path.resolve(__dirname, '..', '..', 'Frontend  - Vanilla JS');
app.use(express.static(frontendDir));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/departments', departmentsRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/chat', chatRoutes);

// Global error handler
app.use((err, req, res, next) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error',
  });
});

module.exports = app;
