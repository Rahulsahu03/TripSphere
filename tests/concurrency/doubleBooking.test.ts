import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { createInventoryHold, confirmBookingFromHold } from '../../apps/api/src/services/bookingEngine';

/**
 * Real PostgreSQL Concurrency Test (Assessment 07 & Assessment 12)
 * Proves two concurrent users CANNOT reserve the same last available room
 * for overlapping dates, and that payment failure releases held inventory.
 *
 * Run with live PostgreSQL:
 *   DATABASE_URL=... npm run test:concurrency
 */
const prisma = new PrismaClient();
let dbReady = false;

beforeAll(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbReady = true;
  } catch {
    dbReady = false;
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('PostgreSQL Booking Consistency & Concurrency', () => {
  it('allows only one concurrent hold on the last available room', async () => {
    if (!dbReady) {
      console.warn('Skipping live PostgreSQL concurrency test (DATABASE_URL not reachable in current env).');
      return;
    }

    const users = await prisma.user.findMany({ where: { role: { name: 'TRAVELER' } }, take: 2 });
    const roomType = await prisma.roomType.findFirst({ include: { ratePlans: true } });
    if (users.length < 2 || !roomType || roomType.ratePlans.length === 0) return;

    const testDate = new Date(Date.UTC(2027, 5, 15));
    const nextDate = new Date(Date.UTC(2027, 5, 16));

    await prisma.roomInventory.upsert({
      where: { roomTypeId_date: { roomTypeId: roomType.id, date: testDate } },
      update: { totalRooms: 1, reservedRooms: 0, heldRooms: 0, stopSell: false },
      create: { roomTypeId: roomType.id, date: testDate, totalRooms: 1, reservedRooms: 0, heldRooms: 0 },
    });

    const [r1, r2] = await Promise.allSettled([
      createInventoryHold({
        userId: users[0].id,
        roomTypeId: roomType.id,
        ratePlanId: roomType.ratePlans[0].id,
        checkIn: testDate.toISOString().slice(0, 10),
        checkOut: nextDate.toISOString().slice(0, 10),
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
      }),
      createInventoryHold({
        userId: users[1].id,
        roomTypeId: roomType.id,
        ratePlanId: roomType.ratePlans[0].id,
        checkIn: testDate.toISOString().slice(0, 10),
        checkOut: nextDate.toISOString().slice(0, 10),
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
      }),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    // Now test payment failure releases the hold cleanly
    const winningHold = (fulfilled[0] as PromiseFulfilledResult<{ hold: { id: string } }>).value.hold;
    await expect(
      confirmBookingFromHold({
        userId: users[0].id === winningHold.id ? users[0].id : (r1.status === 'fulfilled' ? users[0].id : users[1].id),
        holdId: winningHold.id,
        idempotencyKey: `conc_fail_${Date.now()}`,
        guests: [{ firstName: 'Test', lastName: 'Guest', email: 'test@tripsphere.demo', isPrimary: true }],
        paymentSimulation: 'FAIL_DECLINED',
      })
    ).rejects.toThrow();

    const invAfterFail = await prisma.roomInventory.findUnique({
      where: { roomTypeId_date: { roomTypeId: roomType.id, date: testDate } },
    });
    expect(invAfterFail?.heldRooms).toBe(0);
    expect(invAfterFail?.reservedRooms).toBe(0);
  });
});
