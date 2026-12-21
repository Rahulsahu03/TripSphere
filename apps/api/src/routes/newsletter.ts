import { Router } from 'express';
import { newsletterSchema } from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { sendSuccess } from '../middleware/errorHandler';

export const newsletterRouter = Router();

newsletterRouter.post('/subscribe', async (req, res, next) => {
  try {
    const { email } = newsletterSchema.parse(req.body);
    const sub = await prisma.newsletterSubscription.upsert({
      where: { email: email.toLowerCase().trim() },
      update: { isActive: true },
      create: { email: email.toLowerCase().trim(), isActive: true },
    });
    return sendSuccess(res, { subscribed: true, email: sub.email }, 201);
  } catch (err) {
    return next(err);
  }
});
