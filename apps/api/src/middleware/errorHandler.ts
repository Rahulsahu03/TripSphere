import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { logger } from '../lib/logger';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination?: { page: number; limit: number; total: number }
) {
  const requestId = res.req?.requestId ?? 'unknown';
  const meta: Record<string, unknown> = {
    requestId,
    timestamp: new Date().toISOString(),
  };

  if (pagination) {
    const totalPages = Math.max(1, Math.ceil(pagination.total / pagination.limit));
    meta.pagination = {
      ...pagination,
      totalPages,
      hasNext: pagination.page < totalPages,
      hasPrev: pagination.page > 1,
    };
  }

  return res.status(statusCode).json({
    success: true,
    data,
    meta,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const requestId = req.requestId ?? 'unknown';

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      meta: { requestId, timestamp: new Date().toISOString() },
    });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'One or more input fields are invalid.',
        details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
      },
      meta: { requestId, timestamp: new Date().toISOString() },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A record with this unique identifier already exists.',
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'The requested resource was not found.',
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      });
    }
  }

  logger.error('Unhandled API error', {
    requestId,
    method: req.method,
    path: req.path,
    error: err instanceof Error ? err.message : String(err),
  });

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again later.',
    },
    meta: { requestId, timestamp: new Date().toISOString() },
  });
}
