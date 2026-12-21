import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { registerSchema, loginSchema } from '@tripsphere/shared';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { AppError, sendSuccess } from '../middleware/errorHandler';
import {
  authenticate,
  issueTokenPair,
  setAuthCookies,
  clearAuthCookies,
  hashToken,
} from '../middleware/auth';

export const authRouter = Router();

authRouter.post('/register', async (req, res, next) => {
  try {
    const input = registerSchema.parse(req.body);
    const email = input.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const role = await prisma.role.findUnique({ where: { name: input.role } });
    if (!role) {
      throw new AppError(500, 'ROLE_NOT_FOUND', 'Default user role is not configured.');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        roleId: role.id,
      },
      include: { role: true },
    });

    const authUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role.name,
    };

    const { accessToken, refreshToken } = await issueTokenPair(authUser, {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });
    setAuthCookies(res, accessToken, refreshToken);

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        actorRole: user.role.name,
        action: 'USER_REGISTERED',
        resourceType: 'USER',
        resourceId: user.id,
        requestId: req.requestId,
        ipAddress: req.ip,
      },
    });

    return sendSuccess(
      res,
      {
        user: {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          phone: user.phone,
          role: user.role.name,
        },
        accessToken,
      },
      201
    );
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const email = input.email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const authUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role.name,
    };

    const { accessToken, refreshToken } = await issueTokenPair(authUser, {
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });
    setAuthCookies(res, accessToken, refreshToken);

    return sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role.name,
      },
      accessToken,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies?.ts_refresh_token || req.body?.refreshToken;
    if (!token) {
      throw new AppError(401, 'NO_REFRESH_TOKEN', 'Refresh token is missing.');
    }

    let payload: { sub: string; jti: string };
    try {
      payload = jwt.verify(token, env.JWT_REFRESH_SECRET) as { sub: string; jti: string };
    } catch {
      throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.');
    }

    const tokenHash = hashToken(token);
    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { role: true } } },
    });

    if (!stored || stored.revokedAt || stored.expiresAt <= new Date()) {
      // Possible token reuse attack — revoke whole family
      if (stored?.familyId) {
        await prisma.refreshToken.updateMany({
          where: { familyId: stored.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      clearAuthCookies(res);
      throw new AppError(401, 'TOKEN_REVOKED', 'Refresh token has been revoked.');
    }

    const authUser = {
      id: stored.user.id,
      email: stored.user.email,
      firstName: stored.user.firstName,
      lastName: stored.user.lastName,
      role: stored.user.role.name,
    };

    const nextPair = await issueTokenPair(authUser, {
      familyId: stored.familyId,
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedBy: hashToken(nextPair.refreshToken) },
    });

    setAuthCookies(res, nextPair.accessToken, nextPair.refreshToken);
    return sendSuccess(res, { accessToken: nextPair.accessToken, user: authUser });
  } catch (err) {
    return next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.ts_refresh_token || req.body?.refreshToken;
    if (token) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    clearAuthCookies(res);
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
});

authRouter.get('/profile', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { role: true },
    });
    if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    return sendSuccess(res, {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role.name,
      permissions: user.role.permissions,
      createdAt: user.createdAt,
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const { firstName, lastName, phone } = req.body ?? {};
    const updated = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(typeof firstName === 'string' && firstName.trim() ? { firstName: firstName.trim() } : {}),
        ...(typeof lastName === 'string' && lastName.trim() ? { lastName: lastName.trim() } : {}),
        ...(typeof phone === 'string' ? { phone: phone.trim() } : {}),
      },
      include: { role: true },
    });
    return sendSuccess(res, {
      id: updated.id,
      email: updated.email,
      firstName: updated.firstName,
      lastName: updated.lastName,
      phone: updated.phone,
      role: updated.role.name,
    });
  } catch (err) {
    return next(err);
  }
});
