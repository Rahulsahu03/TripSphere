import { app } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { getRedis, closeRedis } from './lib/redis';
import { releaseExpiredHolds } from './services/bookingEngine';

if (!process.env.VERCEL) {
  getRedis();

  const server = app.listen(env.API_PORT, () => {
    logger.info(`TripSphere API server listening on port ${env.API_PORT}`, {
      env: env.NODE_ENV,
      docsUrl: `http://localhost:${env.API_PORT}/api/docs`,
    });
  });

  // Safety fallback sweep for expired holds in case Redis worker is offline
  const sweepTimer = setInterval(() => {
    releaseExpiredHolds()
      .then(({ releasedCount }) => {
        if (releasedCount > 0) {
          logger.info('Released expired inventory holds', { releasedCount });
        }
      })
      .catch(() => {
        // Non-fatal background sweep error when DB is initializing
      });
  }, 60_000);

  async function shutdown(signal: string) {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    clearInterval(sweepTimer);
    server.close(async () => {
      await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
      logger.info('Shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export default app;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = app;
  module.exports.default = app;
  module.exports.app = app;
}
