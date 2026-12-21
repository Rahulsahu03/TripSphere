import { PrismaClient } from '@prisma/client';
import { logger } from './logger';

declare global {
  // eslint-disable-next-line no-var
  var __tripspherePrisma: PrismaClient | undefined;
}

export const prisma =
  global.__tripspherePrisma ??
  new PrismaClient({
    log: [
      { emit: 'event', level: 'error' },
      { emit: 'event', level: 'warn' },
    ],
  });

if (process.env.NODE_ENV !== 'production') {
  global.__tripspherePrisma = prisma;
}

prisma.$on('error' as never, (e: { message: string }) => {
  logger.error('Prisma client error', { message: e.message });
});

prisma.$on('warn' as never, (e: { message: string }) => {
  logger.warn('Prisma client warning', { message: e.message });
});
