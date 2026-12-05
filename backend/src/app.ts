import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { generalLimiter, getActiveRateLimitBackend } from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import configRoutes from './routes/config.routes';
import authRoutes from './routes/auth.routes';
import applicationsRoutes from './routes/applications.routes';
import documentsRoutes from './routes/documents.routes';
import trackingRoutes from './routes/tracking.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.frontendOrigin
    .split(',')
    .map((o) => o.trim())
    .filter((o) => Boolean(o) && o !== '*');

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(generalLimiter);
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'business-customer-onboarding-api',
      rateLimitStore: getActiveRateLimitBackend(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/config', configRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/applications', applicationsRoutes);
  app.use('/api/applications', documentsRoutes);
  app.use('/api/applications', trackingRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(errorHandler);

  return app;
}
