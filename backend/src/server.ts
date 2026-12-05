import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env, isCloudinaryConfigured } from './config/env';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] Business Customer Onboarding API listening on http://localhost:${env.port}`);
    console.log(
      `[storage] Document storage provider: ${isCloudinaryConfigured ? 'Cloudinary (authenticated)' : 'Local signed dev vault'}`
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[api] Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[api] Failed to start server:', err);
  process.exit(1);
});
