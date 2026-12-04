import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pingDatabase } from './config/database.js';
import { getEnv } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { apiRateLimiter } from './middlewares/rateLimiter.js';
import { requestContextMiddleware } from './middlewares/requestContext.js';
import { sanitizeInputMiddleware } from './middlewares/validate.js';
import auditRoutes from './routes/auditRoutes.js';
import authRoutes from './routes/authRoutes.js';
import billingRoutes from './routes/billingRoutes.js';
import { categoriesRouter, productsRouter } from './routes/catalogRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import { dashboardRouter, reportsRouter } from './routes/reportsRoutes.js';
import { backupsRouter, settingsRouter, subscriptionRouter } from './routes/shopRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import { purchasesRouter, suppliersRouter } from './routes/supplierPurchaseRoutes.js';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(requestContextMiddleware);
  app.use(sanitizeInputMiddleware);

  // Health & readiness probes
  app.get('/', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'shopkeeper-management-system-api' });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'shopkeeper-management-system-api' });
  });

  app.get('/readyz', async (_req, res) => {
    try {
      const ok = await pingDatabase();
      if (!ok) {
        res.status(503).json({ status: 'not_ready', db: 'disconnected' });
        return;
      }
      res.status(200).json({ status: 'ready', db: 'connected' });
    } catch {
      res.status(503).json({ status: 'not_ready', db: 'error' });
    }
  });

  // API v1
  app.use('/api/v1', apiRateLimiter);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/invoices', billingRoutes);
  app.use('/api/v1/customers', customerRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/suppliers', suppliersRouter);
  app.use('/api/v1/purchases', purchasesRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/staff', staffRoutes);
  app.use('/api/v1/audit-events', auditRoutes);
  app.use('/api/v1/settings', settingsRouter);
  app.use('/api/v1/subscription', subscriptionRouter);
  app.use('/api/v1/backups', backupsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
