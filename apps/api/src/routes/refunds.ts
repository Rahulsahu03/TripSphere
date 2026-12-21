import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { canTransition, REFUND_TRANSITIONS } from '@tripsphere/shared';

export const refundsRouter = Router();

refundsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const where = req.user!.role === 'TRAVELER' ? { reservation: { userId: req.user!.id } } : {};
    const items = await prisma.refund.findMany({
      where,
      include: {
        reservation: {
          select: {
            bookingReference: true,
            totalMinor: true,
            property: { select: { name: true, city: true } },
          },
        },
        payment: { select: { providerPaymentId: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

refundsRouter.patch(
  '/:id/status',
  authenticate,
  authorize('SUPPORT_AGENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const { status, reason } = req.body ?? {};
      const existing = await prisma.refund.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new AppError(404, 'REFUND_NOT_FOUND', 'Refund not found.');

      if (!canTransition(REFUND_TRANSITIONS, existing.status, status)) {
        throw new AppError(
          409,
          'INVALID_STATE_TRANSITION',
          `Cannot transition refund from ${existing.status} to ${status}.`
        );
      }

      const updated = await prisma.refund.update({
        where: { id: existing.id },
        data: {
          status,
          processedBy: req.user!.id,
          processedAt: status === 'PROCESSED' ? new Date() : existing.processedAt,
          ...(reason ? { reason } : {}),
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'REFUND_STATUS_UPDATED',
          resourceType: 'REFUND',
          resourceId: existing.id,
          requestId: req.requestId,
          beforeState: { status: existing.status },
          afterState: { status },
        },
      });

      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);
