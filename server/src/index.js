import { createApp } from './app.js';
import { config } from './config/env.js';
import { closeDb, getDb } from './database/db.js';

// Initialize SQLite schema & idempotent seed data on startup
getDb();

const app = createApp({ getDb });

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Mandi Khata server listening on http://0.0.0.0:${config.port} (${config.nodeEnv})`);
  console.log(`SQLite storage: ${config.dbPath}`);
});

function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}. Shutting down Mandi Khata gracefully...`);
  server.close(() => {
    closeDb();
    console.log('HTTP server and SQLite database closed cleanly.');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

