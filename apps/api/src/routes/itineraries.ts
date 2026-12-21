import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';

export const itinerariesRouter = Router();

itinerariesRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const items = await prisma.itinerary.findMany({
      where: req.user!.role === 'ADMIN' ? {} : { userId: req.user!.id },
      include: {
        reservation: {
          select: {
            bookingReference: true,
            checkInDate: true,
            checkOutDate: true,
            status: true,
            property: { select: { name: true, city: true, country: true, address: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return sendSuccess(res, items);
  } catch (err) {
    return next(err);
  }
});

itinerariesRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const item = await prisma.itinerary.findUnique({
      where: { id: String(req.params.id) },
      include: {
        reservation: {
          include: {
            property: true,
            roomType: true,
            guests: true,
          },
        },
      },
    });
    if (!item) throw new AppError(404, 'ITINERARY_NOT_FOUND', 'Itinerary not found.');
    if (item.userId !== req.user!.id && req.user!.role !== 'ADMIN' && req.user!.role !== 'SUPPORT_AGENT') {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this itinerary.');
    }
    return sendSuccess(res, item);
  } catch (err) {
    return next(err);
  }
});
