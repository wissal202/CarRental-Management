import 'dotenv/config';
import { once } from 'node:events';
import app from './app.js';
import { closePool, initializePool } from './config/database.js';

const port = Number(process.env.PORT) || 3000;

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]+$/.test(error.code)
    ? error.code
    : 'UNKNOWN';
}

async function closePoolSafely() {
  try {
    await closePool();
    console.log('Oracle connection pool closed.');
    return true;
  } catch (error) {
    console.error(`Oracle connection pool shutdown failed (${safeErrorCode(error)}).`);
    return false;
  }
}

async function startServer() {
  try {
    await initializePool();
  } catch (error) {
    console.error(`Oracle connection pool initialization failed (${safeErrorCode(error)}). HTTP server was not started.`);
    await closePoolSafely();
    process.exitCode = 1;
    return;
  }

  console.log('Oracle connection pool initialized successfully.');

  const server = app.listen(port);
  try {
    await once(server, 'listening');
  } catch (error) {
    console.error(`HTTP server startup failed (${safeErrorCode(error)}).`);
    await closePoolSafely();
    process.exitCode = 1;
    return;
  }

  console.log(`Car Rental API listening on http://localhost:${port}`);

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received. Stopping the HTTP server...`);

    server.close(async (error) => {
      if (error) {
        console.error(`HTTP server shutdown failed (${safeErrorCode(error)}).`);
      }

      const poolClosed = await closePoolSafely();
      if (error || !poolClosed) process.exitCode = 1;
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

await startServer();
