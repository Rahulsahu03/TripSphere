import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import YAML from 'yaml';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { requestIdMiddleware } from './middleware/requestId';
import { errorHandler, AppError } from './middleware/errorHandler';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { propertiesRouter } from './routes/properties';
import { roomsRouter } from './routes/rooms';
import { bookingsRouter } from './routes/bookings';
import { paymentsRouter } from './routes/payments';
import { refundsRouter } from './routes/refunds';
import { itinerariesRouter } from './routes/itineraries';
import { notificationsRouter } from './routes/notifications';
import { supportRouter } from './routes/support';
import { adminRouter } from './routes/admin';
import { newsletterRouter } from './routes/newsletter';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  const allowedOrigins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  if (process.env.VERCEL_URL) {
    allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
  }
  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          env.NODE_ENV === 'development' ||
          origin.endsWith('.vercel.app')
        ) {
          return callback(null, true);
        }
        return callback(new AppError(403, 'CORS_DENIED', 'Origin not allowed by CORS policy.'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.use(
    '/api',
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again shortly.' },
      },
    })
  );

  // Health, readiness & Prometheus metrics (available at both / and /api/* for Vercel /api rewrite)
  app.use('/', healthRouter);
  app.use('/api', healthRouter);

  // Interactive OpenAPI / Swagger UI
  const openApiPath = path.resolve(__dirname, '../../../docs/openapi.yaml');
  if (fs.existsSync(openApiPath)) {
    const doc = YAML.parse(fs.readFileSync(openApiPath, 'utf8'));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(doc));
  }

  // Versioned REST API v1
  const v1 = express.Router();
  v1.use('/auth', authRouter);
  v1.use('/properties', propertiesRouter);
  v1.use('/rooms', roomsRouter);
  v1.use('/bookings', bookingsRouter);
  v1.use('/payments', paymentsRouter);
  v1.use('/refunds', refundsRouter);
  v1.use('/itineraries', itinerariesRouter);
  v1.use('/notifications', notificationsRouter);
  v1.use('/support', supportRouter);
  v1.use('/admin', adminRouter);
  v1.use('/newsletter', newsletterRouter);

  app.use('/api/v1', v1);

  // 404 fallback
  app.use((_req, _res, next) => {
    next(new AppError(404, 'ROUTE_NOT_FOUND', 'Requested API endpoint does not exist.'));
  });

  app.use(errorHandler);
  return app;
}

export const app = createApp();
export default app;

// Ensure CommonJS hosts (including Vercel Express runtime) receive the Express app function directly
if (typeof module !== 'undefined' && module.exports) {
  module.exports = app;
  module.exports.default = app;
  module.exports.app = app;
  module.exports.createApp = createApp;
}
