import { NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import * as authService from '../services/authService.js';
import { sendSuccess } from '../utils/response.js';

const REFRESH_COOKIE_NAME = 'sms_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  const isProd = getEnv().NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: getEnv().SESSION_TTL_HOURS * 3600 * 1000,
    path: '/api/v1/auth',
  });
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { emailOrPhone, password } = req.body;
    const result = await authService.loginWithPassword(emailOrPhone, password, {
      correlationId: req.correlationId,
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, result, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function demoLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { role } = req.body;
    const result = await authService.demoLoginByRole(role, {
      correlationId: req.correlationId,
      userAgent: req.header('user-agent'),
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, result, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    const result = await authService.refreshSession(token);
    setRefreshCookie(res, result.refreshToken);
    sendSuccess(res, result, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.auth?.sessionId) {
      await authService.logoutSession(req.auth.sessionId);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
    sendSuccess(res, { loggedOut: true }, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function lock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await authService.lockActiveSession(req.auth!.sessionId);
    sendSuccess(res, { session }, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function unlock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await authService.unlockActiveSession(
      req.auth!.sessionId,
      req.auth!.userId,
      req.body.password
    );
    sendSuccess(res, result, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendSuccess(
      res,
      {
        session: {
          id: req.auth!.sessionId,
          userId: req.auth!.userId,
          shopId: req.tenant!.shopId,
          expiresAt: req.auth!.sessionExpiresAt.toISOString(),
          locked: req.auth!.sessionLocked,
        },
        user: {
          id: req.auth!.userId,
          name: req.auth!.name,
          email: req.auth!.email,
          phone: req.auth!.phone,
          status: 'active',
        },
        membership: {
          id: req.tenant!.membershipId,
          userId: req.auth!.userId,
          shopId: req.tenant!.shopId,
          role: req.tenant!.role,
          status: 'active',
        },
        shop: req.tenant!.shop.toJSON(),
        subscription: req.tenant!.subscription ? req.tenant!.subscription.toJSON() : null,
        permissions: req.tenant!.permissions,
      },
      200,
      req.correlationId
    );
  } catch (err) {
    next(err);
  }
}
