import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { Role } from '../constants/domain.js';
import { ROLE_PERMISSIONS } from '../constants/rbac.js';
import { MembershipModel } from '../models/Membership.js';
import { SessionModel } from '../models/Session.js';
import { ShopModel } from '../models/Shop.js';
import { SubscriptionModel } from '../models/Subscription.js';
import { UserModel } from '../models/User.js';
import { recordAuditEvent } from './auditService.js';
import { Errors } from '../utils/errors.js';
import { hashToken, makeId } from '../utils/id.js';

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  session: {
    id: string;
    userId: string;
    shopId: string;
    expiresAt: string;
    locked: boolean;
  };
  user: Record<string, unknown>;
  membership: Record<string, unknown>;
  shop: Record<string, unknown>;
  subscription: Record<string, unknown> | null;
  permissions: string[];
}

function signAccessToken(userId: string, sessionId: string, shopId: string): string {
  const env = getEnv();
  return jwt.sign({ sub: userId, sid: sessionId, shopId }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
  });
}

async function createSessionForUser(
  userId: string,
  meta: { correlationId?: string; userAgent?: string; ipAddress?: string }
): Promise<AuthSessionResponse> {
  const user = await UserModel.findById(userId).exec();
  if (!user || user.status !== 'active') {
    throw Errors.forbidden('Invalid credentials or inactive account.');
  }

  const membership = await MembershipModel.findOne({ userId: user._id, status: 'active' }).exec();
  if (!membership) {
    throw Errors.forbidden('No active shop membership found for this account.');
  }

  const [shop, subscription] = await Promise.all([
    ShopModel.findById(membership.shopId).exec(),
    SubscriptionModel.findOne({ shopId: membership.shopId }).exec(),
  ]);
  if (!shop || shop.status !== 'active') {
    throw Errors.forbidden('Shop account is unavailable.');
  }

  const env = getEnv();
  const rawRefreshToken = crypto.randomBytes(48).toString('hex');
  const sessionId = makeId('ses');
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_HOURS * 3600 * 1000);

  await SessionModel.create({
    _id: sessionId,
    userId: user._id,
    shopId: shop._id,
    refreshTokenHash: hashToken(rawRefreshToken),
    locked: false,
    expiresAt,
    userAgent: meta.userAgent,
    ipAddress: meta.ipAddress,
  });

  await recordAuditEvent({
    shopId: shop._id,
    correlationId: meta.correlationId,
    actorId: user._id,
    actorName: user.name,
    actorRole: membership.role,
    action: 'auth:login_success',
    entityType: 'Session',
    entityRef: user._id,
    summary: `${user.name} signed in as ${membership.role}`,
    outcome: 'success',
  });

  const accessToken = signAccessToken(user._id, sessionId, shop._id);

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    session: {
      id: sessionId,
      userId: user._id,
      shopId: shop._id,
      expiresAt: expiresAt.toISOString(),
      locked: false,
    },
    user: user.toJSON(),
    membership: membership.toJSON(),
    shop: shop.toJSON(),
    subscription: subscription ? subscription.toJSON() : null,
    permissions: ROLE_PERMISSIONS[membership.role],
  };
}

export async function loginWithPassword(
  emailOrPhone: string,
  password: string,
  meta: { correlationId?: string; userAgent?: string; ipAddress?: string }
): Promise<AuthSessionResponse> {
  const trimmed = emailOrPhone.trim();
  const normalizedEmail = trimmed.toLowerCase();

  const user = await UserModel.findOne({
    $or: [{ email: normalizedEmail }, { phone: trimmed }],
  })
    .select('+passwordHash')
    .exec();

  if (!user) {
    throw Errors.unauthorized('Invalid credentials. Please check your login details.');
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw Errors.rateLimited('Account temporarily locked due to repeated failed attempts.');
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    const nextAttempts = (user.failedLoginAttempts || 0) + 1;
    const lockedUntil = nextAttempts >= 10 ? new Date(Date.now() + 10 * 60 * 1000) : null;
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: nextAttempts, lockedUntil } }
    ).exec();
    throw Errors.unauthorized('Invalid credentials. Please check your login details.');
  }

  if (user.status !== 'active') {
    throw Errors.forbidden('Invalid credentials or inactive account.');
  }

  if (user.failedLoginAttempts > 0 || user.lockedUntil) {
    await UserModel.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: 0, lockedUntil: null } }
    ).exec();
  }

  return createSessionForUser(user._id, meta);
}

export async function demoLoginByRole(
  role: Role,
  meta: { correlationId?: string; userAgent?: string; ipAddress?: string }
): Promise<AuthSessionResponse> {
  if (!getEnv().ENABLE_DEMO_AUTH) {
    throw Errors.forbidden('Demo quick sign-in is disabled in this environment.');
  }

  const membership = await MembershipModel.findOne({
    shopId: 'shop_annapurna',
    role,
    status: 'active',
  }).exec();
  if (!membership) {
    throw Errors.notFound('No active demo user found for this role.');
  }

  return createSessionForUser(membership.userId, meta);
}

export async function refreshSession(rawRefreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  session: { id: string; userId: string; shopId: string; expiresAt: string; locked: boolean };
}> {
  if (!rawRefreshToken) {
    throw Errors.unauthorized('Refresh token missing.');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const session = await SessionModel.findOne({ refreshTokenHash: tokenHash }).exec();
  if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
    throw Errors.sessionExpired();
  }
  if (session.locked) {
    throw Errors.sessionExpired('Session is locked. Please unlock with your password.');
  }

  const user = await UserModel.findById(session.userId).exec();
  const membership = await MembershipModel.findOne({
    userId: session.userId,
    shopId: session.shopId,
    status: 'active',
  }).exec();
  if (!user || user.status !== 'active' || !membership) {
    throw Errors.unauthorized('Account or shop membership is inactive.');
  }

  const nextRefreshToken = crypto.randomBytes(48).toString('hex');
  const nextExpiresAt = new Date(Date.now() + getEnv().SESSION_TTL_HOURS * 3600 * 1000);
  session.refreshTokenHash = hashToken(nextRefreshToken);
  session.expiresAt = nextExpiresAt;
  await session.save();

  const accessToken = signAccessToken(user._id, session._id, session.shopId);
  return {
    accessToken,
    refreshToken: nextRefreshToken,
    session: {
      id: session._id,
      userId: session.userId,
      shopId: session.shopId,
      expiresAt: nextExpiresAt.toISOString(),
      locked: session.locked,
    },
  };
}

export async function logoutSession(sessionId: string): Promise<void> {
  await SessionModel.updateOne({ _id: sessionId }, { $set: { revokedAt: new Date() } }).exec();
}

export async function lockActiveSession(sessionId: string) {
  const updated = await SessionModel.findByIdAndUpdate(
    sessionId,
    { $set: { locked: true } },
    { new: true }
  ).exec();
  if (!updated) throw Errors.sessionExpired();
  return {
    id: updated._id,
    userId: updated.userId,
    shopId: updated.shopId,
    expiresAt: updated.expiresAt.toISOString(),
    locked: updated.locked,
  };
}

export async function unlockActiveSession(sessionId: string, userId: string, password: string) {
  const user = await UserModel.findById(userId).select('+passwordHash').exec();
  if (!user || user.status !== 'active') {
    throw Errors.unauthorized('User unavailable.');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw Errors.unauthorized('Invalid credentials. Please try again.');
  }

  const nextExpiresAt = new Date(Date.now() + getEnv().SESSION_TTL_HOURS * 3600 * 1000);
  const updated = await SessionModel.findOneAndUpdate(
    { _id: sessionId, revokedAt: null },
    { $set: { locked: false, expiresAt: nextExpiresAt } },
    { new: true }
  ).exec();
  if (!updated) {
    throw Errors.sessionExpired();
  }

  const accessToken = signAccessToken(user._id, updated._id, updated.shopId);
  return {
    accessToken,
    session: {
      id: updated._id,
      userId: updated.userId,
      shopId: updated.shopId,
      expiresAt: updated.expiresAt.toISOString(),
      locked: updated.locked,
    },
  };
}

export async function revokeUserSessions(userId: string, shopId?: string): Promise<void> {
  const filter: Record<string, unknown> = { userId, revokedAt: null };
  if (shopId) filter.shopId = shopId;
  await SessionModel.updateMany(filter, { $set: { revokedAt: new Date() } }).exec();
}
