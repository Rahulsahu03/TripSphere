import dotenv from 'dotenv';
import path from 'path';
import Redis from 'ioredis';
import { Queue, Worker, Job } from 'bullmq';
import { PrismaClient, Prisma, HoldStatus, JobStatus } from '@prisma/client';
import { enumerateStayNights, parseIsoDateOnly, formatIsoDateOnly } from '@tripsphere/shared';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const WORKER_CONCURRENCY = Number(process.env.WORKER_CONCURRENCY || 5);
const HOLD_CLEANUP_INTERVAL_MS = Number(process.env.HOLD_CLEANUP_INTERVAL_MS || 30000);

const prisma = new PrismaClient();
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

const maintenanceQueue = new Queue('tripsphere-maintenance', { connection });

async function logJobState(
  queue: string,
  job: Job,
  status: JobStatus,
  lastError?: string
) {
  try {
    await prisma.backgroundJob.upsert({
      where: { externalId: String(job.id) },
      update: {
        status,
        attempts: job.attemptsMade + 1,
        lastError: lastError ?? null,
        completedAt: status === JobStatus.COMPLETED ? new Date() : undefined,
      },
      create: {
        queue,
        jobName: job.name,
        externalId: String(job.id),
        payload: (job.data ?? {}) as Prisma.InputJsonValue,
        status,
        attempts: job.attemptsMade + 1,
        maxAttempts: job.opts.attempts ?? 3,
        lastError: lastError ?? null,
      },
    });
  } catch (err) {
    console.warn(JSON.stringify({ level: 'warn', msg: 'Failed logging job state', error: (err as Error).message }));
  }
}

async function releaseExpiredHolds(): Promise<number> {
  const expired = await prisma.inventoryHold.findMany({
    where: { status: HoldStatus.ACTIVE, expiresAt: { lte: new Date() } },
    select: { id: true },
    take: 50,
  });

  let released = 0;
  for (const h of expired) {
    await prisma.$transaction(async (tx) => {
      const hold = await tx.inventoryHold.findUnique({ where: { id: h.id } });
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

      await tx.roomInventory.updateMany({
        where: { roomTypeId: hold.roomTypeId, date: { in: nightDates } },
        data: { heldRooms: { decrement: hold.roomsCount }, version: { increment: 1 } },
      });

      await tx.inventoryHold.update({
        where: { id: hold.id },
        data: { status: HoldStatus.EXPIRED },
      });
      released++;
    });
  }
  return released;
}

const worker = new Worker(
  'tripsphere-maintenance',
  async (job: Job) => {
    await logJobState('tripsphere-maintenance', job, JobStatus.RUNNING);

    if (job.name === 'release-expired-holds') {
      const releasedCount = await releaseExpiredHolds();
      console.log(JSON.stringify({ level: 'info', service: 'tripsphere-worker', job: job.name, releasedCount }));
      return { releasedCount };
    }

    if (job.name === 'reconcile-inventory') {
      const anomalies = await prisma.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id" FROM "RoomInventory"
          WHERE ("reservedRooms" + "heldRooms") > "totalRooms"
             OR "reservedRooms" < 0
             OR "heldRooms" < 0
        `
      );
      console.log(
        JSON.stringify({
          level: anomalies.length > 0 ? 'error' : 'info',
          service: 'tripsphere-worker',
          job: job.name,
          anomaliesFound: anomalies.length,
        })
      );
      return { anomaliesFound: anomalies.length };
    }

    return { skipped: true };
  },
  { connection, concurrency: WORKER_CONCURRENCY }
);

worker.on('completed', (job) => {
  logJobState('tripsphere-maintenance', job, JobStatus.COMPLETED);
});

worker.on('failed', (job, err) => {
  if (job) {
    const isFinal = job.attemptsMade + 1 >= (job.opts.attempts ?? 3);
    logJobState(
      'tripsphere-maintenance',
      job,
      isFinal ? JobStatus.DEAD_LETTER : JobStatus.FAILED,
      err.message
    );
  }
  console.error(JSON.stringify({ level: 'error', service: 'tripsphere-worker', error: err.message }));
});

async function scheduleRecurringJobs() {
  await maintenanceQueue.add(
    'release-expired-holds',
    {},
    {
      repeat: { every: HOLD_CLEANUP_INTERVAL_MS },
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 50,
      removeOnFail: 100,
    }
  );

  await maintenanceQueue.add(
    'reconcile-inventory',
    {},
    {
      repeat: { every: 5 * 60 * 1000 },
      attempts: 3,
      backoff: { type: 'exponential', delay: 5000 },
      removeOnComplete: 20,
      removeOnFail: 50,
    }
  );

  console.log(JSON.stringify({ level: 'info', service: 'tripsphere-worker', msg: 'Worker initialized and recurring jobs scheduled' }));
}

scheduleRecurringJobs().catch((err) => {
  console.error('Failed scheduling jobs:', err);
});

async function shutdown(signal: string) {
  console.log(JSON.stringify({ level: 'info', service: 'tripsphere-worker', msg: `Received ${signal}, shutting down...` }));
  await worker.close();
  await maintenanceQueue.close();
  await connection.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
