import { Router } from 'express';
import crypto from 'crypto';
import { createSupportTicketSchema } from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';

export const supportRouter = Router();

supportRouter.get('/lookup', authenticate, authorize('SUPPORT_AGENT', 'ADMIN'), async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q) return sendSuccess(res, []);

    const items = await prisma.reservation.findMany({
      where: {
        OR: [
          { bookingReference: { contains: q, mode: 'insensitive' } },
          { user: { email: { contains: q, mode: 'insensitive' } } },
          { guests: { some: { email: { contains: q, mode: 'insensitive' } } } },
        ],
      },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        property: { select: { name: true, city: true, country: true } },
        roomType: { select: { name: true } },
        payments: true,
        refunds: true,
      },
      take: 20,
      orderBy: { createdAt: 'desc' },
    });

    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

supportRouter.get('/tickets', authenticate, async (req, res, next) => {
  try {
    const where =
      req.user!.role === 'SUPPORT_AGENT' || req.user!.role === 'ADMIN'
        ? {}
        : { userId: req.user!.id };

    const items = await prisma.supportTicket.findMany({
      where,
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        reservation: { select: { bookingReference: true, status: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

supportRouter.post('/tickets', authenticate, async (req, res, next) => {
  try {
    const input = createSupportTicketSchema.parse(req.body);
    const ticketNumber = `SUP-${new Date().getUTCFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const created = await prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId: req.user!.id,
        reservationId: input.reservationId,
        subject: input.subject,
        description: input.description,
        priority: input.priority,
      },
    });
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
});

supportRouter.patch(
  '/tickets/:id',
  authenticate,
  authorize('SUPPORT_AGENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const { status, resolution } = req.body ?? {};
      const existing = await prisma.supportTicket.findUnique({ where: { id: String(req.params.id) } });
      if (!existing) throw new AppError(404, 'TICKET_NOT_FOUND', 'Ticket not found.');

      const updated = await prisma.supportTicket.update({
        where: { id: existing.id },
        data: {
          ...(status ? { status } : {}),
          ...(resolution ? { resolution } : {}),
          assignedToId: req.user!.id,
          ...(status === 'RESOLVED' || status === 'CLOSED' ? { resolvedAt: new Date() } : {}),
        },
      });
      return sendSuccess(res, updated);
    } catch (err) {
      return next(err);
    }
  }
);
