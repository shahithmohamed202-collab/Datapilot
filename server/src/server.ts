import http from 'node:http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';

async function bootstrap(): Promise<void> {
  try {
    await connectDatabase();
    console.log('[server] Connected to MongoDB');
  } catch (error) {
    console.warn(
      '[server] MongoDB connection unavailable at startup. Health endpoint will report degraded status until MongoDB is reachable.',
      error instanceof Error ? error.message : error,
    );
  }

  const app = createApp();
  const server = http.createServer(app);

  server.listen(env.PORT, () => {
    console.log(
      `[server] DataPilot API listening on http://localhost:${env.PORT}${env.API_PREFIX} (${env.NODE_ENV})`,
    );
  });

  const gracefulShutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
}

void bootstrap();
