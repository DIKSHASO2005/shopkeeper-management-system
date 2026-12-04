import { Router } from 'express';
import * as reportsController from '../controllers/reportsController.js';
import { authenticate, requirePermission } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  dashboardQuerySchema,
  reportDaysQuerySchema,
  reportExportQuerySchema,
} from '../validators/shopStaffValidators.js';

export const dashboardRouter = Router();
dashboardRouter.use(authenticate());
dashboardRouter.get(
  '/',
  requirePermission('dashboard:view'),
  validate({ query: dashboardQuerySchema }),
  reportsController.getDashboard
);

export const reportsRouter = Router();
reportsRouter.use(authenticate());
reportsRouter.get(
  '/sales',
  requirePermission('reports:view'),
  validate({ query: reportDaysQuerySchema }),
  reportsController.getSalesReport
);
reportsRouter.get(
  '/payments',
  requirePermission('reports:view'),
  validate({ query: reportDaysQuerySchema }),
  reportsController.getPaymentsReport
);
reportsRouter.get('/inventory', requirePermission('reports:view'), reportsController.getInventoryReport);
reportsRouter.get(
  '/margin',
  requirePermission('reports:view'),
  validate({ query: reportDaysQuerySchema }),
  reportsController.getMarginReport
);
reportsRouter.get(
  '/export',
  requirePermission('reports:export'),
  validate({ query: reportExportQuerySchema }),
  reportsController.exportReportCsv
);
