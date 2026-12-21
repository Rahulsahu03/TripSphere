import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { isRedisReady } from '../lib/redis';
import { env } from '../config/env';

export const healthRouter = Router();

const startTime = Date.now();

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'tripsphere-api',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round((Date.now() - startTime) / 1000),
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (_req, res) => {
  let dbHealthy = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  const status = dbHealthy ? 'ready' : 'not_ready';
  res.status(dbHealthy ? 200 : 503).json({
    status,
    checks: {
      postgres: dbHealthy ? 'up' : 'down',
      redis: isRedisReady() ? 'up' : 'degraded',
      paymentProvider: env.PAYMENT_PROVIDER,
      emailProvider: env.EMAIL_PROVIDER,
    },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/metrics', async (_req, res) => {
  const mem = process.memoryUsage();
  let reservationsCount = 0;
  let activeHoldsCount = 0;
  try {
    [reservationsCount, activeHoldsCount] = await Promise.all([
      prisma.reservation.count(),
      prisma.inventoryHold.count({ where: { status: 'ACTIVE' } }),
    ]);
  } catch {
    // Non-fatal metrics fallback
  }

  res.type('text/plain').send(
    [
      '# HELP tripsphere_uptime_seconds Process uptime in seconds',
      '# TYPE tripsphere_uptime_seconds gauge',
      `tripsphere_uptime_seconds ${Math.round((Date.now() - startTime) / 1000)}`,
      '# HELP tripsphere_memory_rss_bytes Resident set size memory in bytes',
      '# TYPE tripsphere_memory_rss_bytes gauge',
      `tripsphere_memory_rss_bytes ${mem.rss}`,
      '# HELP tripsphere_reservations_total Total reservations in database',
      '# TYPE tripsphere_reservations_total gauge',
      `tripsphere_reservations_total ${reservationsCount}`,
      '# HELP tripsphere_active_holds Total active inventory holds',
      '# TYPE tripsphere_active_holds gauge',
      `tripsphere_active_holds ${activeHoldsCount}`,
    ].join('\n')
  );
});
