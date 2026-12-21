import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { verifyWebhookSignature } from '../lib/sandboxProviders';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';

export const paymentsRouter = Router();

// POST /api/v1/payments/webhook — Idempotent HMAC-verified sandbox webhook receiver
paymentsRouter.post('/webhook', async (req, res, next) => {
  try {
    const signature = req.header('X-Sandbox-Signature');
    const rawBody = JSON.stringify(req.body ?? {});
    const sigValid = verifyWebhookSignature(rawBody, signature);

    if (!sigValid) {
      throw new AppError(401, 'INVALID_SIGNATURE', 'Webhook HMAC signature verification failed.');
    }

    const { providerEventId, providerPaymentId, eventType, payload } = req.body ?? {};
    if (!providerEventId || !providerPaymentId || !eventType) {
      throw new AppError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Missing required webhook fields.');
    }

    // Duplicate webhook protection via unique providerEventId
    const existingEvent = await prisma.paymentEvent.findUnique({
      where: { providerEventId },
    });
    if (existingEvent) {
      return sendSuccess(res, { acknowledged: true, duplicate: true, eventId: providerEventId });
    }

    const payment = await prisma.payment.findUnique({ where: { providerPaymentId } });
    if (!payment) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment reference not found.');
    }

    await prisma.paymentEvent.create({
      data: {
        paymentId: payment.id,
        providerEventId,
        eventType,
        payload: payload ?? req.body,
        signatureValid: true,
      },
    });

    return sendSuccess(res, { acknowledged: true, duplicate: false, eventId: providerEventId });
  } catch (err) {
    return next(err);
  }
});

// GET /api/v1/payments — Monitoring list for Admin/Support
paymentsRouter.get('/', authenticate, authorize('ADMIN', 'SUPPORT_AGENT'), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    const [total, items] = await Promise.all([
      prisma.payment.count(),
      prisma.payment.findMany({
        skip: (page - 1) * limit,
        take: limit,
        include: {
          reservation: { select: { bookingReference: true, status: true, property: { select: { name: true } } } },
          events: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    return sendSuccess(res, items, 200, { page, limit, total });
  } catch (err) {
    return next(err);
  }
});
