import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { releaseExpiredHolds } from '../services/bookingEngine';

export const adminRouter = Router();

adminRouter.use(authenticate, authorize('ADMIN'));

adminRouter.get('/analytics', async (_req, res, next) => {
  try {
    const [
      usersCount,
      propertiesCount,
      reservationsCount,
      confirmedCount,
      cancelledCount,
      openTicketsCount,
      activeHoldsCount,
      revenueAgg,
      refundsAgg,
      recentReservations,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.property.count({ where: { status: 'ACTIVE' } }),
      prisma.reservation.count(),
      prisma.reservation.count({ where: { status: 'CONFIRMED' } }),
      prisma.reservation.count({ where: { status: 'CANCELLED' } }),
      prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      prisma.inventoryHold.count({ where: { status: 'ACTIVE' } }),
      prisma.payment.aggregate({
        where: { status: 'CAPTURED' },
        _sum: { amountMinor: true },
      }),
      prisma.refund.aggregate({
        where: { status: 'PROCESSED' },
        _sum: { amountMinor: true },
      }),
      prisma.reservation.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          property: { select: { name: true, city: true } },
          user: { select: { firstName: true, lastName: true, email: true } },
        },
      }),
    ]);

    return sendSuccess(res, {
      usersCount,
      propertiesCount,
      reservationsCount,
      confirmedCount,
      cancelledCount,
      openTicketsCount,
      activeHoldsCount,
      grossRevenue: (revenueAgg._sum.amountMinor ?? 0) / 100,
      totalRefunds: (refundsAgg._sum.amountMinor ?? 0) / 100,
      recentReservations,
    });
  } catch (err) {
    return next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    const [total, users] = await Promise.all([
      prisma.user.count(),
      prisma.user.findMany({
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          isActive: true,
          createdAt: true,
          role: { select: { name: true } },
          _count: { select: { reservations: true, managedProperties: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return sendSuccess(res, users, 200, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30)));
    const [total, items] = await Promise.all([
      prisma.auditLog.count(),
      prisma.auditLog.findMany({
        skip: (page - 1) * limit,
        take: limit,
        include: { actor: { select: { email: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return sendSuccess(res, items, 200, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});

adminRouter.post('/holds/release-expired', async (_req, res, next) => {
  try {
    const result = await releaseExpiredHolds();
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});
