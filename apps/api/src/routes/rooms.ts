import { Router } from 'express';
import {
  updateInventorySchema,
  enumerateStayNights,
  parseIsoDateOnly,
  formatIsoDateOnly,
  toMinorUnits,
} from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { cacheDeletePattern } from '../lib/redis';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { calculatePrice } from '../lib/pricingClient';

export const roomsRouter = Router();

// GET /api/v1/rooms/:roomTypeId/availability
roomsRouter.get('/:roomTypeId/availability', async (req, res, next) => {
  try {
    const { roomTypeId } = req.params;
    const checkIn = String(req.query.checkIn ?? '');
    const checkOut = String(req.query.checkOut ?? '');
    const roomsCount = Math.max(1, Number(req.query.rooms ?? 1));
    const adultsCount = Math.max(1, Number(req.query.adults ?? 2));
    const childrenCount = Math.max(0, Number(req.query.children ?? 0));
    const ratePlanId = typeof req.query.ratePlanId === 'string' ? req.query.ratePlanId : undefined;
    const discountCode = typeof req.query.discountCode === 'string' ? req.query.discountCode : undefined;

    if (!checkIn || !checkOut || checkOut <= checkIn) {
      throw new AppError(400, 'INVALID_DATES', 'Valid checkIn and checkOut (YYYY-MM-DD) dates are required.');
    }

    const nights = enumerateStayNights(checkIn, checkOut);
    const nightDates = nights.map((d) => parseIsoDateOnly(d));

    const roomType = await prisma.roomType.findUnique({
      where: { id: roomTypeId },
      include: {
        property: true,
        ratePlans: { where: { isActive: true } },
        seasonalRates: { where: { isActive: true } },
        inventory: { where: { date: { in: nightDates } }, orderBy: { date: 'asc' } },
      },
    });

    if (!roomType) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found.');

    const available =
      roomType.inventory.length === nights.length &&
      roomType.inventory.every(
        (d) => !d.stopSell && d.totalRooms - d.reservedRooms - d.heldRooms >= roomsCount
      );

    const minRoomsLeft =
      roomType.inventory.length === nights.length
        ? Math.min(...roomType.inventory.map((d) => d.totalRooms - d.reservedRooms - d.heldRooms))
        : 0;

    const ratePlan =
      roomType.ratePlans.find((rp) => rp.id === ratePlanId) ?? roomType.ratePlans[0];

    const taxRule =
      (await prisma.taxRule.findFirst({ where: { country: roomType.property.country, isActive: true } })) ??
      (await prisma.taxRule.findFirst({ where: { country: 'DEFAULT', isActive: true } }));

    const discountRule = discountCode
      ? await prisma.discountRule.findFirst({
          where: {
            code: discountCode.trim().toUpperCase(),
            isActive: true,
            validFrom: { lte: new Date() },
            validUntil: { gte: new Date() },
          },
        })
      : null;

    const pricing = ratePlan
      ? await calculatePrice(
          {
            currency: roomType.currency,
            roomsCount,
            adultsCount,
            childrenCount,
            ratePlanModifierPct: Number(ratePlan.priceModifierPct),
            nights: roomType.inventory.map((row) => {
              const dateStr = formatIsoDateOnly(row.date);
              const matched = roomType.seasonalRates
                .filter((s) => formatIsoDateOnly(s.startDate) <= dateStr && dateStr <= formatIsoDateOnly(s.endDate))
                .sort((a, b) => b.priority - a.priority)[0];
              return {
                date: dateStr,
                basePriceMinor: roomType.basePriceMinor,
                priceOverrideMinor: row.priceOverrideMinor,
                seasonalMultiplier: matched ? Number(matched.multiplier) : 1,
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
          },
          req.requestId
        )
      : null;

    return sendSuccess(res, {
      roomTypeId,
      checkIn,
      checkOut,
      nightsCount: nights.length,
      available,
      minRoomsLeft: Math.max(0, minRoomsLeft),
      dailyInventory: roomType.inventory.map((d) => ({
        date: formatIsoDateOnly(d.date),
        totalRooms: d.totalRooms,
        reservedRooms: d.reservedRooms,
        heldRooms: d.heldRooms,
        availableRooms: Math.max(0, d.totalRooms - d.reservedRooms - d.heldRooms),
        stopSell: d.stopSell,
        priceOverrideMinor: d.priceOverrideMinor,
      })),
      pricing,
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/v1/rooms/inventory — Property Manager updates date-based inventory
roomsRouter.put(
  '/inventory',
  authenticate,
  authorize('PROPERTY_MANAGER', 'ADMIN'),
  async (req, res, next) => {
    try {
      const input = updateInventorySchema.parse(req.body);
      const roomType = await prisma.roomType.findUnique({
        where: { id: input.roomTypeId },
        include: { property: true },
      });
      if (!roomType) throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found.');

      if (req.user!.role === 'PROPERTY_MANAGER' && roomType.property.managerId !== req.user!.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only manage inventory for your assigned properties.');
      }

      const start = parseIsoDateOnly(input.startDate);
      const end = parseIsoDateOnly(input.endDate);
      const dates: Date[] = [];
      const cursor = new Date(start.getTime());
      while (cursor <= end) {
        dates.push(new Date(cursor.getTime()));
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      if (dates.length > 90) {
        throw new AppError(400, 'RANGE_TOO_LARGE', 'Inventory updates are limited to 90 days per request.');
      }

      const priceOverrideMinor =
        input.priceOverride === undefined
          ? undefined
          : input.priceOverride === null
          ? null
          : toMinorUnits(input.priceOverride);

      const updated = await prisma.$transaction(async (tx) => {
        const results = [];
        for (const date of dates) {
          const existing = await tx.roomInventory.findUnique({
            where: { roomTypeId_date: { roomTypeId: input.roomTypeId, date } },
          });
          if (existing && input.totalRooms < existing.reservedRooms + existing.heldRooms) {
            throw new AppError(
              409,
              'BELOW_COMMITTED_INVENTORY',
              `Cannot reduce totalRooms below committed (${existing.reservedRooms} reserved + ${existing.heldRooms} held) on ${formatIsoDateOnly(date)}.`
            );
          }

          const row = await tx.roomInventory.upsert({
            where: { roomTypeId_date: { roomTypeId: input.roomTypeId, date } },
            update: {
              totalRooms: input.totalRooms,
              ...(priceOverrideMinor !== undefined ? { priceOverrideMinor } : {}),
              ...(input.stopSell !== undefined ? { stopSell: input.stopSell } : {}),
              version: { increment: 1 },
            },
            create: {
              roomTypeId: input.roomTypeId,
              date,
              totalRooms: input.totalRooms,
              priceOverrideMinor: priceOverrideMinor ?? null,
              stopSell: input.stopSell ?? false,
            },
          });
          results.push(row);
        }
        return results;
      });

      await cacheDeletePattern('search:*');
      await prisma.auditLog.create({
        data: {
          actorId: req.user!.id,
          actorRole: req.user!.role,
          action: 'INVENTORY_UPDATED',
          resourceType: 'ROOM_TYPE',
          resourceId: input.roomTypeId,
          requestId: req.requestId,
          afterState: { startDate: input.startDate, endDate: input.endDate, totalRooms: input.totalRooms, stopSell: input.stopSell },
        },
      });

      return sendSuccess(res, { updatedDays: updated.length, startDate: input.startDate, endDate: input.endDate });
    } catch (err) {
      return next(err);
    }
  }
);
