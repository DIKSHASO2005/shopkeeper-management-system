import { NextFunction, Request, Response } from 'express';
import * as staffAuditService from '../services/staffAuditService.js';
import { sendSuccess } from '../utils/response.js';

export async function listStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await staffAuditService.listStaffAndInvitations(req.tenant!.shopId);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function inviteStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const invitation = await staffAuditService.inviteStaff(
      req.tenant!,
      req.auth!,
      req.body,
      req.correlationId
    );
    sendSuccess(res, invitation, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await staffAuditService.acceptInvitation(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body?.password,
      req.correlationId
    );
    sendSuccess(res, result, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitationByToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await staffAuditService.acceptInvitationByToken(
      req.body.token,
      req.body.password,
      req.correlationId
    );
    sendSuccess(res, result, 201, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function updateRole(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await staffAuditService.updateStaffRole(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.body.role,
      req.correlationId
    );
    sendSuccess(res, updated, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function toggleStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await staffAuditService.toggleStaffStatus(
      req.tenant!,
      req.auth!,
      req.params.id,
      req.correlationId
    );
    sendSuccess(res, updated, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}

export async function listAuditEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await staffAuditService.listAuditEvents(req.tenant!.shopId, req.query);
    sendSuccess(res, data, 200, req.correlationId);
  } catch (err) {
    next(err);
  }
}
