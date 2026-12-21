import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';

export const notificationsRouter = Router();

notificationsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    return sendSuccess(res, { items, unreadCount });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.patch('/:id/read', authenticate, async (req, res, next) => {
  try {
    const notif = await prisma.notification.findUnique({ where: { id: String(req.params.id) } });
    if (!notif) throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    if (notif.userId !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Cannot modify another user’s notification.');
    }
    const updated = await prisma.notification.update({
      where: { id: notif.id },
      data: { isRead: true, readAt: new Date() },
    });
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.post('/read-all', authenticate, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return sendSuccess(res, { updated: true });
  } catch (err) {
    return next(err);
  }
});
