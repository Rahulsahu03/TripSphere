import { Router } from 'express';
import { createHoldSchema, confirmBookingSchema, cancelBookingSchema } from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import {
  createInventoryHold,
  confirmBookingFromHold,
  cancelReservation,
  releaseHoldById,
} from '../services/bookingEngine';

export const bookingsRouter = Router();

// POST /api/v1/bookings/hold — Create atomic temporary inventory hold
bookingsRouter.post('/hold', authenticate, async (req, res, next) => {
  try {
    const input = createHoldSchema.parse(req.body);
    const result = await createInventoryHold({
      userId: req.user!.id,
      ...input,
      requestId: req.requestId,
    });
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/v1/bookings/hold/:holdId — Manually release an active hold
bookingsRouter.delete('/hold/:holdId', authenticate, async (req, res, next) => {
  try {
    const hold = await prisma.inventoryHold.findUnique({ where: { id: String(req.params.holdId) } });
    if (!hold) throw new AppError(404, 'HOLD_NOT_FOUND', 'Hold not found.');
    if (hold.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'You cannot release another user’s hold.');
    }
    await releaseHoldById(hold.id, 'RELEASED');
    return sendSuccess(res, { released: true, holdId: hold.id });
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/bookings/confirm — Verify sandbox payment & confirm reservation idempotently
bookingsRouter.post('/confirm', authenticate, async (req, res, next) => {
  try {
    const input = confirmBookingSchema.parse(req.body);
    const result = await confirmBookingFromHold({
      userId: req.user!.id,
      ...input,
      requestId: req.requestId,
      ipAddress: req.ip,
    });
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/bookings — List own bookings (Traveler), property bookings (Manager), or all (Support/Admin)
bookingsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;

    const where: Record<string, unknown> = {};
    if (req.user!.role === 'TRAVELER') {
      where.userId = req.user!.id;
    } else if (req.user!.role === 'PROPERTY_MANAGER') {
      where.property = { managerId: req.user!.id };
    }
    if (status) where.status = status;

    const [total, items] = await Promise.all([
      prisma.reservation.count({ where }),
      prisma.reservation.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          property: {
            select: {
              id: true,
              name: true,
              slug: true,
              city: true,
              country: true,
              address: true,
              images: { take: 1, orderBy: { sortOrder: 'asc' } },
            },
          },
          roomType: { select: { id: true, name: true, bedConfiguration: true } },
          ratePlan: { select: { id: true, name: true, includesBreakfast: true, isRefundable: true } },
          payments: { select: { id: true, status: true, amountMinor: true, providerPaymentId: true } },
          refunds: { select: { id: true, status: true, amountMinor: true, penaltyMinor: true } },
          itinerary: { select: { id: true, title: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return sendSuccess(res, items, 200, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/bookings/manager/stats — Property Manager KPIs & revenue analytics
bookingsRouter.get(
  '/manager/stats',
  authenticate,
  authorize('PROPERTY_MANAGER', 'ADMIN'),
  async (req, res, next) => {
    try {
      const propertyFilter = req.user!.role === 'ADMIN' ? {} : { property: { managerId: req.user!.id } };

      const [propertiesCount, totalReservations, confirmedCount, cancelledCount, revenueAgg, recent] =
        await Promise.all([
          prisma.property.count({
            where: req.user!.role === 'ADMIN' ? {} : { managerId: req.user!.id },
          }),
          prisma.reservation.count({ where: propertyFilter }),
          prisma.reservation.count({ where: { ...propertyFilter, status: 'CONFIRMED' } }),
          prisma.reservation.count({ where: { ...propertyFilter, status: 'CANCELLED' } }),
          prisma.reservation.aggregate({
            where: { ...propertyFilter, status: { in: ['CONFIRMED', 'CHECKED_IN', 'CHECKED_OUT'] } },
            _sum: { totalMinor: true },
          }),
          prisma.reservation.findMany({
            where: propertyFilter,
            take: 8,
            orderBy: { createdAt: 'desc' },
            include: {
              property: { select: { name: true, city: true } },
              roomType: { select: { name: true } },
              guests: { where: { isPrimary: true }, take: 1 },
            },
          }),
        ]);

      return sendSuccess(res, {
        propertiesCount,
        totalReservations,
        confirmedCount,
        cancelledCount,
        totalRevenue: (revenueAgg._sum.totalMinor ?? 0) / 100,
        occupancyRate: totalReservations > 0 ? Math.round((confirmedCount / Math.max(totalReservations, 1)) * 100) : 0,
        recentReservations: recent,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// GET /api/v1/bookings/:idOrRef — Booking details with strict ownership check
bookingsRouter.get('/:idOrRef', authenticate, async (req, res, next) => {
  try {
    const idOrRef = String(req.params.idOrRef);
    const reservation = await prisma.reservation.findFirst({
      where: { OR: [{ id: idOrRef }, { bookingReference: idOrRef }] },
      include: {
        property: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 3 }, cancellationPolicy: true } },
        roomType: true,
        ratePlan: { include: { cancellationPolicy: true } },
        guests: true,
        payments: { include: { events: true } },
        refunds: true,
        itinerary: true,
      },
    });

    if (!reservation) throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');

    if (req.user!.role === 'TRAVELER' && reservation.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this reservation.');
    }
    if (req.user!.role === 'PROPERTY_MANAGER' && reservation.property.managerId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'You do not manage this property.');
    }

    return sendSuccess(res, reservation);
  } catch (err) {
    return next(err);
  }
});

// POST /api/v1/bookings/:id/cancel — Cancel reservation & calculate refund
bookingsRouter.post('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const input = cancelBookingSchema.parse(req.body ?? {});
    const result = await cancelReservation({
      reservationId: String(req.params.id),
      actorId: req.user!.id,
      actorRole: req.user!.role,
      reason: input.reason,
      requestId: req.requestId,
    });
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});
