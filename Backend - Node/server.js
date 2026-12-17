const http = require('http');
const app = require('./src/app');
const { PORT } = require('./src/config/env');
const { connectDB } = require('./src/config/db');
const { initSocketServer } = require('./src/realtime/socketServer');
const { seedIfEmpty } = require('./src/seed/seedData');

async function bootstrap() {
  try {
    await connectDB();
    await seedIfEmpty();

    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`[Server] Running on http://localhost:${PORT}`);
      console.log(`[Socket] Socket.IO ready for connections`);
    });
  } catch (err) {
    console.error('[Bootstrap Failed]', err);
    process.exit(1);
  }
}

bootstrap();
