import crypto from 'crypto';
import { Prisma, HoldStatus, ReservationStatus, PaymentStatus, RefundStatus } from '@prisma/client';
import {
  enumerateStayNights,
  parseIsoDateOnly,
  formatIsoDateOnly,
  canTransition,
  RESERVATION_TRANSITIONS,
} from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { calculatePrice } from '../lib/pricingClient';
import { chargeSandboxPayment, issueSandboxRefund, sendSandboxEmail } from '../lib/sandboxProviders';
import { logger } from '../lib/logger';

interface LockedInventoryRow {
  id: string;
  roomTypeId: string;
  date: Date;
  totalRooms: number;
  reservedRooms: number;
  heldRooms: number;
  priceOverrideMinor: number | null;
  stopSell: boolean;
}

function generateBookingReference(): string {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  const yr = new Date().getUTCFullYear();
  return `TS-${yr}-${token}`;
}

export async function createInventoryHold(params: {
  userId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  discountCode?: string;
  requestId?: string;
}) {
  const nights = enumerateStayNights(params.checkIn, params.checkOut);
  if (nights.length > 30) {
    throw new AppError(400, 'MAX_STAY_EXCEEDED', 'Maximum stay length is 30 nights.');
  }

  const nightDates = nights.map((d) => parseIsoDateOnly(d));

  // Fetch room type, property, rate plan, seasonal rates, discount, tax
  const roomType = await prisma.roomType.findUnique({
    where: { id: params.roomTypeId },
    include: {
      property: true,
      seasonalRates: { where: { isActive: true } },
    },
  });

  if (!roomType || !roomType.isActive || roomType.property.status !== 'ACTIVE') {
    throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type is unavailable.');
  }

  const ratePlan = await prisma.ratePlan.findFirst({
    where: { id: params.ratePlanId, roomTypeId: params.roomTypeId, isActive: true },
  });

  if (!ratePlan) {
    throw new AppError(404, 'RATE_PLAN_NOT_FOUND', 'Selected rate plan is unavailable.');
  }

  if (params.adultsCount + params.childrenCount > roomType.maxOccupancy * params.roomsCount) {
    throw new AppError(
      400,
      'MAX_OCCUPANCY_EXCEEDED',
      `Selected room configuration supports up to ${roomType.maxOccupancy * params.roomsCount} guests.`
    );
  }

  const taxRule =
    (await prisma.taxRule.findFirst({
      where: { country: roomType.property.country, isActive: true },
    })) ??
    (await prisma.taxRule.findFirst({
      where: { country: 'DEFAULT', isActive: true },
    }));

  const discountRule = params.discountCode
    ? await prisma.discountRule.findFirst({
        where: {
          code: params.discountCode.trim().toUpperCase(),
          isActive: true,
          validFrom: { lte: new Date() },
          validUntil: { gte: new Date() },
        },
      })
    : null;

  const expiresAt = new Date(Date.now() + env.HOLD_EXPIRY_MINUTES * 60 * 1000);

  // Execute atomic reservation hold with PostgreSQL row-level locking (FOR UPDATE)
  const holdResult = await prisma.$transaction(
    async (tx) => {
      // Lock rows ordered by date ascending to prevent deadlocks
      const lockedRows = await tx.$queryRaw<LockedInventoryRow[]>(
        Prisma.sql`
          SELECT "id", "roomTypeId", "date", "totalRooms", "reservedRooms", "heldRooms", "priceOverrideMinor", "stopSell"
          FROM "RoomInventory"
          WHERE "roomTypeId" = ${params.roomTypeId}
            AND "date" IN (${Prisma.join(nightDates)})
          ORDER BY "date" ASC
          FOR UPDATE
        `
      );

      if (lockedRows.length !== nights.length) {
        throw new AppError(
          409,
          'INVENTORY_NOT_CONFIGURED',
          'Inventory is not available for one or more selected dates.'
        );
      }

      for (const row of lockedRows) {
        if (row.stopSell) {
          throw new AppError(
            409,
            'STOP_SELL',
            `Room sales are closed on ${formatIsoDateOnly(row.date)}.`
          );
        }
        const available = row.totalRooms - row.reservedRooms - row.heldRooms;
        if (available < params.roomsCount) {
          throw new AppError(
            409,
            'INSUFFICIENT_INVENTORY',
            `Only ${Math.max(0, available)} room(s) available on ${formatIsoDateOnly(row.date)}.`
          );
        }
      }

      // Compute price via Python FastAPI Pricing Service (with deterministic fallback)
      const pricingInput = {
        currency: roomType.currency,
        roomsCount: params.roomsCount,
        adultsCount: params.adultsCount,
        childrenCount: params.childrenCount,
        ratePlanModifierPct: Number(ratePlan.priceModifierPct),
        nights: lockedRows.map((row) => {
          const dateStr = formatIsoDateOnly(row.date);
          const matchedSeason = roomType.seasonalRates
            .filter((s) => formatIsoDateOnly(s.startDate) <= dateStr && dateStr <= formatIsoDateOnly(s.endDate))
            .sort((a, b) => b.priority - a.priority)[0];
          return {
            date: dateStr,
            basePriceMinor: roomType.basePriceMinor,
            priceOverrideMinor: row.priceOverrideMinor,
            seasonalMultiplier: matchedSeason ? Number(matchedSeason.multiplier) : 1,
          };
        }),
        discount: discountRule
          ? {
              code: discountRule.code,
              type: discountRule.discountType as 'PERCENTAGE' | 'FIXED_MINOR',
              value: Number(discountRule.discountValue),
              minNights: discountRule.minNights,
              minAmountMinor: discountRule.minAmountMinor,
            }
          : null,
        tax: {
          ratePercent: taxRule ? Number(taxRule.ratePercent) : 12,
          fixedMinor: taxRule ? taxRule.fixedMinor : 0,
        },
      };

      const pricing = await calculatePrice(pricingInput, params.requestId);

      // Increment heldRooms atomically across all stay nights
      await tx.roomInventory.updateMany({
        where: {
          roomTypeId: params.roomTypeId,
          date: { in: nightDates },
        },
        data: {
          heldRooms: { increment: params.roomsCount },
          version: { increment: 1 },
        },
      });

      const hold = await tx.inventoryHold.create({
        data: {
          userId: params.userId,
          roomTypeId: params.roomTypeId,
          ratePlanId: params.ratePlanId,
          checkInDate: parseIsoDateOnly(params.checkIn),
          checkOutDate: parseIsoDateOnly(params.checkOut),
          roomsCount: params.roomsCount,
          adultsCount: params.adultsCount,
          childrenCount: params.childrenCount,
          discountCode: pricing.appliedDiscountCode,
          currency: pricing.currency,
          subtotalMinor: pricing.subtotalMinor,
          discountMinor: pricing.discountMinor,
          taxMinor: pricing.taxMinor,
          totalMinor: pricing.totalMinor,
          pricingJson: pricing as unknown as Prisma.InputJsonValue,
          status: HoldStatus.ACTIVE,
          expiresAt,
        },
        include: {
          roomType: { include: { property: { select: { id: true, name: true, city: true, country: true } } } },
          ratePlan: { select: { id: true, name: true, includesBreakfast: true, isRefundable: true } },
        },
      });

      return { hold, pricing };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10000 }
  );

  return holdResult;
}

export async function confirmBookingFromHold(params: {
  userId: string;
  holdId: string;
  idempotencyKey: string;
  guests: Array<{
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    specialRequests?: string;
    isPrimary?: boolean;
  }>;
  specialRequests?: string;
  paymentSimulation: 'SUCCEED' | 'FAIL_DECLINED' | 'FAIL_TIMEOUT' | 'DUPLICATE_CALLBACK';
  requestId?: string;
  ipAddress?: string;
}) {
  // 1. Idempotency check
  const existingKey = await prisma.idempotencyKey.findUnique({
    where: { key: params.idempotencyKey },
  });
  if (existingKey?.responseBody) {
    return existingKey.responseBody as Record<string, unknown>;
  }

  const existingByKey = await prisma.reservation.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    include: {
      property: true,
      roomType: true,
      ratePlan: true,
      guests: true,
      payments: true,
      itinerary: true,
    },
  });
  if (existingByKey) {
    return { reservation: existingByKey, idempotentReplay: true };
  }

  // 2. Load hold and validate ownership & expiry
  const hold = await prisma.inventoryHold.findUnique({
    where: { id: params.holdId },
    include: {
      roomType: { include: { property: true } },
      ratePlan: true,
    },
  });

  if (!hold) {
    throw new AppError(404, 'HOLD_NOT_FOUND', 'Inventory hold not found.');
  }
  if (hold.userId !== params.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot confirm another user’s inventory hold.');
  }
  if (hold.status !== HoldStatus.ACTIVE) {
    throw new AppError(409, 'HOLD_INACTIVE', `This inventory hold is no longer active (${hold.status}).`);
  }
  if (hold.expiresAt <= new Date()) {
    await releaseHoldById(hold.id, HoldStatus.EXPIRED);
    throw new AppError(409, 'HOLD_EXPIRED', 'Your inventory hold has expired. Please search again.');
  }

  const checkInStr = formatIsoDateOnly(hold.checkInDate);
  const checkOutStr = formatIsoDateOnly(hold.checkOutDate);
  const nights = enumerateStayNights(checkInStr, checkOutStr);
  const nightDates = nights.map((d) => parseIsoDateOnly(d));
  const bookingReference = generateBookingReference();

  // 3. Charge Sandbox Payment BEFORE confirming reservation
  const charge = await chargeSandboxPayment({
    amountMinor: hold.totalMinor,
    currency: hold.currency,
    bookingReference,
    simulation: params.paymentSimulation,
  });

  // 4. Commit or rollback hold atomically based on verified payment status
  const outcome = await prisma.$transaction(
    async (tx) => {
      // Lock inventory rows in deterministic order
      await tx.$queryRaw<LockedInventoryRow[]>(
        Prisma.sql`
          SELECT "id", "roomTypeId", "date", "totalRooms", "reservedRooms", "heldRooms", "priceOverrideMinor", "stopSell"
          FROM "RoomInventory"
          WHERE "roomTypeId" = ${hold.roomTypeId}
            AND "date" IN (${Prisma.join(nightDates)})
          ORDER BY "date" ASC
          FOR UPDATE
        `
      );

      // Re-verify hold is still active inside transaction
      const freshHold = await tx.inventoryHold.findUnique({ where: { id: hold.id } });
      if (!freshHold || freshHold.status !== HoldStatus.ACTIVE) {
        throw new AppError(409, 'HOLD_CONFLICT', 'Inventory hold was already converted or released.');
      }

      if (charge.status !== 'CAPTURED') {
        // PAYMENT FAILED: Release held inventory and DO NOT confirm booking!
        await tx.roomInventory.updateMany({
          where: { roomTypeId: hold.roomTypeId, date: { in: nightDates } },
          data: {
            heldRooms: { decrement: hold.roomsCount },
            version: { increment: 1 },
          },
        });

        await tx.inventoryHold.update({
          where: { id: hold.id },
          data: { status: HoldStatus.RELEASED },
        });

        const failedRes = await tx.reservation.create({
          data: {
            bookingReference,
            userId: params.userId,
            propertyId: hold.roomType.propertyId,
            roomTypeId: hold.roomTypeId,
            ratePlanId: hold.ratePlanId,
            holdId: hold.id,
            checkInDate: hold.checkInDate,
            checkOutDate: hold.checkOutDate,
            nights: nights.length,
            roomsCount: hold.roomsCount,
            adultsCount: hold.adultsCount,
            childrenCount: hold.childrenCount,
            status: ReservationStatus.PAYMENT_FAILED,
            currency: hold.currency,
            subtotalMinor: hold.subtotalMinor,
            discountMinor: hold.discountMinor,
            taxMinor: hold.taxMinor,
            totalMinor: hold.totalMinor,
            discountCode: hold.discountCode,
            specialRequests: params.specialRequests,
            idempotencyKey: params.idempotencyKey,
            pricingBreakdown: hold.pricingJson ?? undefined,
          },
        });

        await tx.payment.create({
          data: {
            reservationId: failedRes.id,
            provider: charge.provider,
            providerPaymentId: charge.providerPaymentId,
            amountMinor: hold.totalMinor,
            currency: hold.currency,
            status: PaymentStatus.FAILED,
            failureReason: charge.failureReason,
            events: {
              create: {
                providerEventId: charge.rawEventId,
                eventType: 'payment.failed',
                payload: { failureReason: charge.failureReason, simulation: params.paymentSimulation },
                signatureValid: true,
              },
            },
          },
        });

        await tx.notification.create({
          data: {
            userId: params.userId,
            type: 'PAYMENT_FAILED',
            channel: 'IN_APP',
            title: `Payment Failed: ${bookingReference}`,
            message: `${charge.failureReason ?? 'Payment could not be completed.'} Your held room has been released.`,
            sentAt: new Date(),
          },
        });

        return { ok: false as const, reservation: failedRes, failureReason: charge.failureReason };
      }

      // PAYMENT CAPTURED: Convert heldRooms -> reservedRooms atomically
      await tx.roomInventory.updateMany({
        where: { roomTypeId: hold.roomTypeId, date: { in: nightDates } },
        data: {
          heldRooms: { decrement: hold.roomsCount },
          reservedRooms: { increment: hold.roomsCount },
          version: { increment: 1 },
        },
      });

      await tx.inventoryHold.update({
        where: { id: hold.id },
        data: { status: HoldStatus.CONVERTED },
      });

      const reservation = await tx.reservation.create({
        data: {
          bookingReference,
          userId: params.userId,
          propertyId: hold.roomType.propertyId,
          roomTypeId: hold.roomTypeId,
          ratePlanId: hold.ratePlanId,
          holdId: hold.id,
          checkInDate: hold.checkInDate,
          checkOutDate: hold.checkOutDate,
          nights: nights.length,
          roomsCount: hold.roomsCount,
          adultsCount: hold.adultsCount,
          childrenCount: hold.childrenCount,
          status: ReservationStatus.CONFIRMED,
          currency: hold.currency,
          subtotalMinor: hold.subtotalMinor,
          discountMinor: hold.discountMinor,
          taxMinor: hold.taxMinor,
          totalMinor: hold.totalMinor,
          discountCode: hold.discountCode,
          specialRequests: params.specialRequests,
          confirmedAt: new Date(),
          idempotencyKey: params.idempotencyKey,
          pricingBreakdown: hold.pricingJson ?? undefined,
          guests: {
            create: params.guests.map((g, idx) => ({
              firstName: g.firstName,
              lastName: g.lastName,
              email: g.email,
              phone: g.phone,
              specialRequests: g.specialRequests,
              isPrimary: g.isPrimary ?? idx === 0,
            })),
          },
          payments: {
            create: {
              provider: charge.provider,
              providerPaymentId: charge.providerPaymentId,
              amountMinor: hold.totalMinor,
              currency: hold.currency,
              status: PaymentStatus.CAPTURED,
              paymentMethod: 'SANDBOX_CARD',
              events: {
                create: {
                  providerEventId: charge.rawEventId,
                  eventType: 'payment.captured',
                  payload: { bookingReference, amountMinor: hold.totalMinor, currency: hold.currency },
                  signatureValid: true,
                },
              },
            },
          },
          itinerary: {
            create: {
              userId: params.userId,
              title: `${hold.roomType.property.city} Stay — ${hold.roomType.property.name}`,
              summary: `${nights.length}-night stay (${checkInStr} to ${checkOutStr})`,
              items: [
                {
                  day: 1,
                  title: 'Check-In',
                  time: hold.roomType.property.checkInTime,
                  notes: `${hold.roomType.property.address}, ${hold.roomType.property.city}`,
                },
                {
                  day: nights.length + 1,
                  title: 'Check-Out',
                  time: hold.roomType.property.checkOutTime,
                  notes: 'Thank you for staying with TripSphere!',
                },
              ],
            },
          },
        },
        include: {
          property: true,
          roomType: true,
          ratePlan: true,
          guests: true,
          payments: true,
          itinerary: true,
        },
      });

      await tx.notification.create({
        data: {
          userId: params.userId,
          type: 'BOOKING_CONFIRMED',
          channel: 'IN_APP',
          title: `Booking Confirmed: ${bookingReference}`,
          message: `Your stay at ${hold.roomType.property.name} (${checkInStr} – ${checkOutStr}) is confirmed.`,
          sentAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: params.userId,
          actorRole: 'TRAVELER',
          action: 'RESERVATION_CONFIRMED',
          resourceType: 'RESERVATION',
          resourceId: reservation.id,
          requestId: params.requestId,
          ipAddress: params.ipAddress,
          afterState: {
            bookingReference,
            status: ReservationStatus.CONFIRMED,
            totalMinor: hold.totalMinor,
          },
        },
      });

      await tx.idempotencyKey.upsert({
        where: { key: params.idempotencyKey },
        update: {},
        create: {
          key: params.idempotencyKey,
          method: 'POST',
          path: '/api/v1/bookings/confirm',
          statusCode: 201,
          responseBody: { reservation: { id: reservation.id, bookingReference, status: reservation.status } },
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });

      return { ok: true as const, reservation };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 }
  );

  if (!outcome.ok) {
    throw new AppError(402, 'PAYMENT_FAILED', outcome.failureReason ?? 'Sandbox payment failed.', {
      bookingReference: outcome.reservation.bookingReference,
      status: outcome.reservation.status,
    });
  }

  // Non-blocking sandbox email confirmation
  const primaryEmail = params.guests[0]?.email;
  if (primaryEmail) {
    sendSandboxEmail({
      to: primaryEmail,
      subject: `TripSphere Booking Confirmed: ${outcome.reservation.bookingReference}`,
      body: `Your reservation at ${outcome.reservation.property.name} is confirmed.`,
      template: 'booking_confirmed',
    }).catch(() => {});
  }

  return { reservation: outcome.reservation, idempotentReplay: false };
}

export async function releaseHoldById(holdId: string, nextStatus: HoldStatus = HoldStatus.RELEASED) {
  await prisma.$transaction(async (tx) => {
    const hold = await tx.inventoryHold.findUnique({ where: { id: holdId } });
    if (!hold || hold.status !== HoldStatus.ACTIVE) return;

    const nights = enumerateStayNights(
      formatIsoDateOnly(hold.checkInDate),
      formatIsoDateOnly(hold.checkOutDate)
    );
    const nightDates = nights.map((d) => parseIsoDateOnly(d));

    await tx.$queryRaw(
      Prisma.sql`
        SELECT "id" FROM "RoomInventory"
        WHERE "roomTypeId" = ${hold.roomTypeId} AND "date" IN (${Prisma.join(nightDates)})
        ORDER BY "date" ASC
        FOR UPDATE
      `
    );

    const stillActive = await tx.inventoryHold.findUnique({ where: { id: holdId } });
    if (!stillActive || stillActive.status !== HoldStatus.ACTIVE) return;

    await tx.roomInventory.updateMany({
      where: { roomTypeId: hold.roomTypeId, date: { in: nightDates } },
      data: {
        heldRooms: { decrement: hold.roomsCount },
        version: { increment: 1 },
      },
    });

    await tx.inventoryHold.update({
      where: { id: holdId },
      data: { status: nextStatus },
    });
  });
}

export async function releaseExpiredHolds(): Promise<{ releasedCount: number }> {
  const expired = await prisma.inventoryHold.findMany({
    where: { status: HoldStatus.ACTIVE, expiresAt: { lte: new Date() } },
    select: { id: true },
    take: 50,
  });

  let releasedCount = 0;
  for (const h of expired) {
    try {
      await releaseHoldById(h.id, HoldStatus.EXPIRED);
      releasedCount++;
    } catch (err) {
      logger.error('Failed releasing expired hold', { holdId: h.id, error: (err as Error).message });
    }
  }
  return { releasedCount };
}

export async function cancelReservation(params: {
  reservationId: string;
  actorId: string;
  actorRole: string;
  reason: string;
  requestId?: string;
}) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: params.reservationId },
    include: {
      property: { include: { cancellationPolicy: true } },
      ratePlan: { include: { cancellationPolicy: true } },
      payments: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  if (!reservation) {
    throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found.');
  }

  // Ownership / role check
  if (
    params.actorRole === 'TRAVELER' &&
    reservation.userId !== params.actorId
  ) {
    throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own reservations.');
  }
  if (
    params.actorRole === 'PROPERTY_MANAGER' &&
    reservation.property.managerId !== params.actorId
  ) {
    throw new AppError(403, 'FORBIDDEN', 'You can only manage reservations for your assigned properties.');
  }

  if (!canTransition(RESERVATION_TRANSITIONS, reservation.status, 'CANCELLED')) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      `Reservation in status ${reservation.status} cannot be cancelled.`
    );
  }

  const policy = reservation.ratePlan.cancellationPolicy ?? reservation.property.cancellationPolicy;
  const hoursUntilCheckIn = (reservation.checkInDate.getTime() - Date.now()) / (1000 * 60 * 60);

  let penaltyMinor = 0;
  if (policy && !policy.isRefundable) {
    penaltyMinor = reservation.totalMinor;
  } else if (policy && hoursUntilCheckIn < policy.freeCancelHours) {
    penaltyMinor = Math.round(reservation.totalMinor * (Number(policy.penaltyPercent) / 100));
  }

  const refundAmountMinor = Math.max(0, reservation.totalMinor - penaltyMinor);
  const nights = enumerateStayNights(
    formatIsoDateOnly(reservation.checkInDate),
    formatIsoDateOnly(reservation.checkOutDate)
  );
  const nightDates = nights.map((d) => parseIsoDateOnly(d));
  const capturedPayment = reservation.payments.find((p) => p.status === PaymentStatus.CAPTURED);

  let providerRefundId: string | null = null;
  if (capturedPayment && refundAmountMinor > 0) {
    const sb = await issueSandboxRefund({
      providerPaymentId: capturedPayment.providerPaymentId,
      amountMinor: refundAmountMinor,
      currency: reservation.currency,
    });
    providerRefundId = sb.providerRefundId;
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw(
      Prisma.sql`
        SELECT "id" FROM "RoomInventory"
        WHERE "roomTypeId" = ${reservation.roomTypeId} AND "date" IN (${Prisma.join(nightDates)})
        ORDER BY "date" ASC
        FOR UPDATE
      `
    );

    if (reservation.status === ReservationStatus.CONFIRMED) {
      await tx.roomInventory.updateMany({
        where: { roomTypeId: reservation.roomTypeId, date: { in: nightDates } },
        data: {
          reservedRooms: { decrement: reservation.roomsCount },
          version: { increment: 1 },
        },
      });
    }

    const cancelled = await tx.reservation.update({
      where: { id: reservation.id },
      data: {
        status: ReservationStatus.CANCELLED,
        cancelFeeMinor: penaltyMinor,
        cancellationReason: params.reason,
        cancelledAt: new Date(),
      },
      include: { property: true, roomType: true, refunds: true },
    });

    let refund = null;
    if (capturedPayment) {
      refund = await tx.refund.create({
        data: {
          reservationId: reservation.id,
          paymentId: capturedPayment.id,
          amountMinor: refundAmountMinor,
          penaltyMinor,
          currency: reservation.currency,
          reason: params.reason,
          status: refundAmountMinor > 0 ? RefundStatus.PROCESSED : RefundStatus.REJECTED,
          providerRefundId: providerRefundId ?? undefined,
          processedBy: params.actorId,
          processedAt: new Date(),
        },
      });

      if (refundAmountMinor > 0) {
        await tx.payment.update({
          where: { id: capturedPayment.id },
          data: {
            status:
              refundAmountMinor === capturedPayment.amountMinor
                ? PaymentStatus.REFUNDED
                : PaymentStatus.PARTIALLY_REFUNDED,
          },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: reservation.userId,
        type: 'BOOKING_CANCELLED',
        channel: 'IN_APP',
        title: `Booking Cancelled: ${reservation.bookingReference}`,
        message: `Your reservation at ${reservation.property.name} was cancelled. Refund amount: $${(refundAmountMinor / 100).toFixed(2)}.`,
        sentAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.actorId,
        actorRole: params.actorRole,
        action: 'RESERVATION_CANCELLED',
        resourceType: 'RESERVATION',
        resourceId: reservation.id,
        requestId: params.requestId,
        beforeState: { status: reservation.status },
        afterState: { status: ReservationStatus.CANCELLED, penaltyMinor, refundAmountMinor },
      },
    });

    return { reservation: cancelled, refund, penaltyMinor, refundAmountMinor };
  });

  return updated;
}
