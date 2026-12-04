import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env.js';
import { Role } from '../constants/domain.js';
import { AuditEventModel } from '../models/AuditEvent.js';
import { MembershipModel } from '../models/Membership.js';
import { StaffInvitationModel } from '../models/StaffInvitation.js';
import { UserModel } from '../models/User.js';
import { createTenantRepo } from '../repositories/tenantRepository.js';
import { AuthContext, TenantContext } from '../types/express.d.js';
import { Errors } from '../utils/errors.js';
import { makeId } from '../utils/id.js';
import { recordAuditEvent } from './auditService.js';
import { revokeUserSessions } from './authService.js';

const invitationRepo = createTenantRepo(StaffInvitationModel);
const membershipRepo = createTenantRepo(MembershipModel);
const auditRepo = createTenantRepo(AuditEventModel);

export async function listStaffAndInvitations(shopId: string) {
  const [memberships, invitations] = await Promise.all([
    membershipRepo.findMany(shopId, {}, { invitedAt: 1 }),
    invitationRepo.findMany(shopId, {}, { createdAt: -1 }),
  ]);

  const userIds = memberships.map((m) => m.userId);
  const users = await UserModel.find({ _id: { $in: userIds } }).exec();
  const userMap = new Map<string, Record<string, unknown>>(
    users.map((u) => [u._id, u.toJSON() as unknown as Record<string, unknown>])
  );

  const staffMembers = memberships
    .map((m) => {
      const user = userMap.get(m.userId);
      if (!user) return null;
      return {
        user,
        membership: (m as unknown as { toJSON: () => unknown }).toJSON(),
      };
    })
    .filter((x): x is { user: Record<string, unknown>; membership: unknown } => x !== null);

  return {
    staffMembers,
    invitations: invitations.map((i) => (i as unknown as { toJSON: () => unknown }).toJSON()),
  };
}

export async function inviteStaff(
  tenant: TenantContext,
  auth: AuthContext,
  payload: { name: string; email: string; phone: string; role: Role },
  correlationId?: string
) {
  const cleanEmail = payload.email.trim().toLowerCase();

  // Check duplicate active staff or pending invitation in this shop
  const memberships = await membershipRepo.findMany(tenant.shopId);
  const existingUsers = await UserModel.find({
    _id: { $in: memberships.map((m) => m.userId) },
    email: cleanEmail,
  }).exec();
  if (existingUsers.length > 0) {
    throw Errors.conflict(`An active or existing staff member with ${cleanEmail} already exists in this shop.`);
  }

  const pendingInvite = await invitationRepo.findOne(tenant.shopId, {
    email: cleanEmail,
    status: 'pending',
  });
  if (pendingInvite) {
    throw Errors.conflict(`A pending invitation for ${cleanEmail} already exists.`);
  }

  const token = `INV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const created = await invitationRepo.create(tenant.shopId, {
    _id: makeId('invt'),
    name: payload.name.trim(),
    email: cleanEmail,
    phone: payload.phone.trim(),
    role: payload.role,
    token,
    expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
    status: 'pending',
    invitedByUserId: auth.userId,
  });

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: 'staff:invite',
    entityType: 'Invitation',
    entityRef: cleanEmail,
    summary: `Invited ${payload.name.trim()} (${cleanEmail}) as ${payload.role}`,
    outcome: 'success',
  });

  return (created as unknown as { toJSON: () => unknown }).toJSON();
}

export async function acceptInvitation(
  tenant: TenantContext,
  auth: AuthContext,
  invitationId: string,
  rawPassword?: string,
  correlationId?: string
) {
  const existingInv = await invitationRepo.findById(tenant.shopId, invitationId);
  if (!existingInv || existingInv.status !== 'pending') {
    throw Errors.validation('Invitation is not valid or has already been used.');
  }
  if (existingInv.expiresAt.getTime() <= Date.now()) {
    await invitationRepo.updateById(tenant.shopId, existingInv._id, { $set: { status: 'expired' } });
    throw Errors.validation('Invitation has expired.');
  }

  const claimed = await StaffInvitationModel.findOneAndUpdate(
    {
      _id: existingInv._id,
      shopId: tenant.shopId,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { status: 'accepted' } },
    { new: true }
  ).exec();
  if (!claimed) {
    throw Errors.validation('Invitation is not valid or has already been used.');
  }

  const existingUser = await UserModel.findOne({ email: claimed.email }).exec();
  let userId: string;
  let userJson: Record<string, unknown>;

  if (existingUser) {
    const existingMembership = await MembershipModel.findOne({
      shopId: tenant.shopId,
      userId: existingUser._id,
    }).exec();
    if (existingMembership) {
      throw Errors.conflict(`User ${claimed.email} already has a membership in this shop.`);
    }
    userId = existingUser._id;
    userJson = existingUser.toJSON();
  } else {
    const passwordHash = await bcrypt.hash(rawPassword || 'staff123', getEnv().BCRYPT_ROUNDS);
    const phone =
      claimed.phone && claimed.phone.trim()
        ? claimed.phone.trim()
        : `98${Math.floor(10000000 + Math.random() * 89999999)}`;
    const newUser = await UserModel.create({
      _id: makeId('usr'),
      name: claimed.name,
      email: claimed.email,
      phone,
      passwordHash,
      status: 'active',
      failedLoginAttempts: 0,
    });
    userId = newUser._id;
    userJson = newUser.toJSON();
  }

  const membership = await membershipRepo.create(tenant.shopId, {
    _id: makeId('mem'),
    userId,
    role: claimed.role,
    status: 'active',
    invitedAt: new Date(),
  });

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: 'staff:invitation_accepted',
    entityType: 'Membership',
    entityRef: claimed.email,
    summary: `Provisioned staff account ${claimed.name} (${claimed.role})`,
    outcome: 'success',
  });

  return {
    user: userJson,
    membership: (membership as unknown as { toJSON: () => unknown }).toJSON(),
  };
}

export async function acceptInvitationByToken(
  token: string,
  password: string,
  correlationId?: string
) {
  const existingInv = await StaffInvitationModel.findOne({
    token: token.trim(),
    status: 'pending',
  }).exec();
  if (!existingInv) {
    throw Errors.validation('Invitation token is invalid or has already been used.');
  }
  if (existingInv.expiresAt.getTime() <= Date.now()) {
    await StaffInvitationModel.updateOne(
      { _id: existingInv._id },
      { $set: { status: 'expired' } }
    ).exec();
    throw Errors.validation('Invitation token has expired.');
  }

  // Atomically claim single-use token so concurrent submissions cannot double-redeem
  const inv = await StaffInvitationModel.findOneAndUpdate(
    {
      _id: existingInv._id,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    },
    { $set: { status: 'accepted' } },
    { new: true }
  ).exec();
  if (!inv) {
    throw Errors.validation('Invitation token is invalid or has already been used.');
  }

  let user = await UserModel.findOne({ email: inv.email }).exec();
  if (user) {
    const existingMembership = await MembershipModel.findOne({
      shopId: inv.shopId,
      userId: user._id,
    }).exec();
    if (existingMembership) {
      throw Errors.conflict(`User ${inv.email} is already a member of this shop.`);
    }
  } else {
    const passwordHash = await bcrypt.hash(password, getEnv().BCRYPT_ROUNDS);
    const phone =
      inv.phone && inv.phone.trim()
        ? inv.phone.trim()
        : `98${Math.floor(10000000 + Math.random() * 89999999)}`;
    user = await UserModel.create({
      _id: makeId('usr'),
      name: inv.name,
      email: inv.email,
      phone,
      passwordHash,
      status: 'active',
      failedLoginAttempts: 0,
    });
  }

  const membership = await membershipRepo.create(inv.shopId, {
    _id: makeId('mem'),
    userId: user._id,
    role: inv.role,
    status: 'active',
    invitedAt: new Date(),
  });

  await recordAuditEvent({
    shopId: inv.shopId,
    correlationId,
    actorId: user._id,
    actorName: user.name,
    actorRole: inv.role,
    action: 'staff:invitation_accepted_token',
    entityType: 'Membership',
    entityRef: inv.email,
    summary: `${inv.name} accepted staff invitation (${inv.role})`,
    outcome: 'success',
  });

  return {
    user: user.toJSON(),
    membership: (membership as unknown as { toJSON: () => unknown }).toJSON(),
  };
}

export async function updateStaffRole(
  tenant: TenantContext,
  auth: AuthContext,
  membershipId: string,
  newRole: Role,
  correlationId?: string
) {
  const mem = await membershipRepo.findById(tenant.shopId, membershipId);
  if (!mem) throw Errors.notFound('Membership not found.');
  if (mem.userId === auth.userId) {
    throw Errors.validation('You cannot modify your own active owner role.');
  }

  const prevRole = mem.role;
  const updated = await membershipRepo.updateById(tenant.shopId, membershipId, {
    $set: { role: newRole },
  });

  // Invalidate existing sessions so new role takes effect on next re-auth/refresh
  await revokeUserSessions(mem.userId, tenant.shopId);

  const targetUser = await UserModel.findById(mem.userId).exec();
  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: 'staff:role_change',
    entityType: 'Membership',
    entityRef: targetUser?.email || membershipId,
    summary: `Changed role for ${targetUser?.name || membershipId}`,
    beforeValue: prevRole,
    afterValue: newRole,
    outcome: 'success',
  });

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function toggleStaffStatus(
  tenant: TenantContext,
  auth: AuthContext,
  membershipId: string,
  correlationId?: string
) {
  const mem = await membershipRepo.findById(tenant.shopId, membershipId);
  if (!mem) throw Errors.notFound('Membership not found.');
  if (mem.userId === auth.userId) {
    throw Errors.validation('You cannot deactivate your own active account.');
  }

  const nextStatus = mem.status === 'active' ? 'deactivated' : 'active';
  const updated = await membershipRepo.updateById(tenant.shopId, membershipId, {
    $set: { status: nextStatus },
  });

  const targetUser = await UserModel.findByIdAndUpdate(
    mem.userId,
    { $set: { status: nextStatus } },
    { new: true }
  ).exec();

  if (nextStatus === 'deactivated') {
    await revokeUserSessions(mem.userId, tenant.shopId);
  }

  await recordAuditEvent({
    shopId: tenant.shopId,
    correlationId,
    actorId: auth.userId,
    actorName: auth.name,
    actorRole: tenant.role,
    action: nextStatus === 'active' ? 'staff:activate' : 'staff:deactivate',
    entityType: 'User',
    entityRef: targetUser?.email || mem.userId,
    summary: `${nextStatus === 'active' ? 'Activated' : 'Deactivated'} staff account ${targetUser?.name || mem.userId}`,
    beforeValue: mem.status,
    afterValue: nextStatus,
    outcome: 'success',
  });

  return (updated as unknown as { toJSON: () => unknown }).toJSON();
}

export async function listAuditEvents(
  shopId: string,
  query: { action?: string; page?: number; limit?: number }
) {
  const filter: Record<string, unknown> = {};
  if (query.action) {
    filter.action = query.action;
  }
  const result = await auditRepo.findPaginated(
    shopId,
    filter,
    { timestamp: -1 },
    { page: query.page, limit: query.limit }
  );
  return {
    ...result,
    items: result.items.map((a) => (a as unknown as { toJSON: () => unknown }).toJSON()),
  };
}
