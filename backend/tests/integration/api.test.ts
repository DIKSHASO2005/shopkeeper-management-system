import fs from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connectDatabase, disconnectDatabase } from '../../src/config/database.js';
import { resetEnvCache } from '../../src/config/env.js';
import { OutboxEventModel } from '../../src/models/OutboxEvent.js';
import { ProductModel } from '../../src/models/Product.js';
import { seedDatabase } from '../../src/scripts/seed.js';
import { processPendingOutboxEvents } from '../../src/services/outboxService.js';
import { startTestMongoReplicaSet, TestMongoHandle } from '../helpers/mongoReplicaHarness.js';

let mongoHandle: TestMongoHandle;
let app: ReturnType<(typeof import('../../src/app.js'))['createApp']>;

async function loginAs(emailOrPhone: string, password: string): Promise<string> {
  const res = await request(app).post('/api/v1/auth/login').send({ emailOrPhone, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken as string;
}

describe('Shopkeeper Management System Backend Integration Suite', () => {
  beforeAll(async () => {
    mongoHandle = await startTestMongoReplicaSet();
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = mongoHandle.uri;
    process.env.JWT_ACCESS_SECRET = 'test-secret-key-with-at-least-32-chars';
    process.env.BCRYPT_ROUNDS = '4';
    process.env.ENABLE_DEMO_AUTH = 'true';
    process.env.LOG_LEVEL = 'error';
    process.env.BACKUP_DIR = '.tmp-test-backups';
    resetEnvCache();

    await connectDatabase(mongoHandle.uri);
    const { createApp } = await import('../../src/app.js');
    app = createApp();
  });

  afterAll(async () => {
    await disconnectDatabase();
    await mongoHandle.stop();
    try {
      fs.rmSync('.tmp-test-backups', { recursive: true, force: true });
    } catch {
      // ignore cleanup race
    }
  });

  beforeEach(async () => {
    await seedDatabase({ reset: true });
  });

  describe('Health & Auth Flows', () => {
    it('serves /healthz and /readyz', async () => {
      const h = await request(app).get('/healthz');
      expect(h.status).toBe(200);
      expect(h.body.status).toBe('ok');

      const r = await request(app).get('/readyz');
      expect(r.status).toBe(200);
      expect(r.body.status).toBe('ready');
    });

    it('rejects invalid credentials generically without leaking passwordHash or account existence', async () => {
      const badUser = await request(app)
        .post('/api/v1/auth/login')
        .send({ emailOrPhone: 'nobody@example.com', password: 'wrong' });
      const badPass = await request(app)
        .post('/api/v1/auth/login')
        .send({ emailOrPhone: 'rajesh@annapurnamart.in', password: 'wrong' });

      expect(badUser.status).toBe(401);
      expect(badPass.status).toBe(401);
      expect(badUser.body.message).toBe(badPass.body.message);
    });

    it('supports login, lock/unlock, refresh, and logout session revocation', async () => {
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ emailOrPhone: 'rajesh@annapurnamart.in', password: 'owner123' });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.success).toBe(true);
      expect(loginRes.body.data.user.passwordHash).toBeUndefined();
      const { accessToken, refreshToken } = loginRes.body.data;

      // Lock session
      const lockRes = await request(app)
        .post('/api/v1/auth/lock')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(lockRes.status).toBe(200);
      expect(lockRes.body.data.session.locked).toBe(true);

      // Protected route blocked while locked
      const blocked = await request(app)
        .get('/api/v1/dashboard')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(blocked.status).toBe(401);
      expect(blocked.body.code).toBe('SESSION_EXPIRED');

      // Unlock session
      const unlockRes = await request(app)
        .post('/api/v1/auth/unlock')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ password: 'owner123' });
      expect(unlockRes.status).toBe(200);

      // Refresh token rotation
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken });
      expect(refreshRes.status).toBe(200);
      const rotatedAccess = refreshRes.body.data.accessToken as string;

      // Logout revokes session
      const logoutRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${rotatedAccess}`);
      expect(logoutRes.status).toBe(200);

      const afterLogout = await request(app)
        .get('/api/v1/dashboard')
        .set('Authorization', `Bearer ${rotatedAccess}`);
      expect(afterLogout.status).toBe(401);
    });

    it('blocks demo-login when ENABLE_DEMO_AUTH is false', async () => {
      process.env.ENABLE_DEMO_AUTH = 'false';
      resetEnvCache();
      const blocked = await request(app)
        .post('/api/v1/auth/demo-login')
        .send({ role: 'owner' });
      expect(blocked.status).toBe(403);
      process.env.ENABLE_DEMO_AUTH = 'true';
      resetEnvCache();
    });
  });

  describe('Multi-Tenant Isolation & RBAC', () => {
    it('blocks cross-tenant access to Shop B invoices and products and ignores spoofed shopId', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      const foreignInvoice = await request(app)
        .get('/api/v1/invoices/inv_shopb_901')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(foreignInvoice.status).toBe(404);

      const foreignPdf = await request(app)
        .get('/api/v1/invoices/inv_shopb_901/pdf')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(foreignPdf.status).toBe(404);

      const foreignProduct = await request(app)
        .get('/api/v1/products/prd_shopb_1')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(foreignProduct.status).toBe(404);

      const ownProduct = await request(app)
        .get('/api/v1/products/prd_1')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownProduct.status).toBe(200);
      expect(ownProduct.body.data.productCode).toBe('SKU-101');

      const productList = await request(app)
        .get('/api/v1/products?q=Shop%20B')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(productList.status).toBe(200);
      expect(productList.body.data.items).toHaveLength(0);

      // Spoofed shopId in body must be ignored; document belongs to resolved shop_annapurna
      const spoofedCreate = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Beverage Mixes', shopId: 'shop_b_isolation' });
      expect(spoofedCreate.status).toBe(201);
      expect(spoofedCreate.body.data.shopId).toBe('shop_annapurna');

      // Confirm security audit event was logged
      const auditRes = await request(app)
        .get('/api/v1/audit-events?action=security:tenant_isolation_blocked')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(auditRes.status).toBe(200);
      expect(auditRes.body.data.items.length).toBeGreaterThanOrEqual(1);
    });

    it('enforces server-side RBAC for cashier and inventory staff and audits denials', async () => {
      const cashierToken = await loginAs('amit@annapurnamart.in', 'cashier123');
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // Cashier cannot change product price
      const priceAttempt = await request(app)
        .patch('/api/v1/products/prd_1')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ sellingPrice: 1 });
      expect(priceAttempt.status).toBe(403);

      // Cashier cannot void invoice
      const voidAttempt = await request(app)
        .post('/api/v1/invoices/inv_1001/void')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ reason: 'test' });
      expect(voidAttempt.status).toBe(403);

      // Cashier cannot exceed 5% discount limit
      const discAttempt = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({
          idempotencyKey: 'idem-cashier-disc-over',
          items: [{ productId: 'prd_1', qty: 1 }],
          discountPercent: 20,
          paymentMethod: 'cash',
          cashOrDigitalPaidAmount: 0,
        });
      expect(discAttempt.status).toBe(403);
      expect(discAttempt.body.code).toBe('DISCOUNT_LIMIT_EXCEEDED');

      // Inventory staff cannot create bills
      const invToken = await loginAs('vikram@annapurnamart.in', 'stock123');
      const invBillAttempt = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${invToken}`)
        .send({
          idempotencyKey: 'idem-inv-bill',
          items: [{ productId: 'prd_1', qty: 1 }],
          discountPercent: 0,
          paymentMethod: 'cash',
          cashOrDigitalPaidAmount: 0,
        });
      expect(invBillAttempt.status).toBe(403);

      // Denied attempts appear in audit log
      const auditRes = await request(app)
        .get('/api/v1/audit-events')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(auditRes.status).toBe(200);
      expect(
        auditRes.body.data.items.some((ev: { outcome: string }) => ev.outcome === 'denied')
      ).toBe(true);
    });
  });

  describe('Catalog, Inventory & Purchases', () => {
    it('validates duplicate SKU, negative price, and manual stock adjustment', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      const dupSku = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          productCode: 'sku-101',
          name: 'Duplicate SKU',
          categoryId: 'cat_staples',
          unit: '1 kg',
          sellingPrice: 100,
          taxSlab: 5,
          stockQty: 5,
          lowStockThreshold: 2,
        });
      expect(dupSku.status).toBe(409);

      const negPrice = await request(app)
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          productCode: 'SKU-NEW',
          name: 'Bad Price',
          categoryId: 'cat_staples',
          unit: '1 kg',
          sellingPrice: -10,
          taxSlab: 5,
          stockQty: 5,
          lowStockThreshold: 2,
        });
      expect(negPrice.status).toBe(400);

      // Inventory staff adjusts stock with reason
      const invToken = await loginAs('vikram@annapurnamart.in', 'stock123');
      const adj = await request(app)
        .post('/api/v1/inventory/adjust')
        .set('Authorization', `Bearer ${invToken}`)
        .send({ productId: 'prd_3', newQty: 60, reason: 'Damaged 4 packs in storage' });
      expect(adj.status).toBe(200);
      expect(adj.body.data.product.stockQty).toBe(60);
      expect(adj.body.data.movement.qtyDelta).toBe(-4);
    });

    it('increases stock once on purchase receive and blocks duplicate receipt', async () => {
      const invToken = await loginAs('vikram@annapurnamart.in', 'stock123');

      // prd_10 starts at 0; pur_2 is draft for 24 units of prd_10 and 20 of prd_6
      const receiveRes = await request(app)
        .post('/api/v1/purchases/pur_2/receive')
        .set('Authorization', `Bearer ${invToken}`)
        .send({
          receivedLines: [
            { productId: 'prd_10', receivedQty: 24 },
            { productId: 'prd_6', receivedQty: 20 },
          ],
        });
      expect(receiveRes.status).toBe(200);
      expect(receiveRes.body.data.status).toBe('received');

      const milkAfter = await ProductModel.findById('prd_10').exec();
      expect(milkAfter?.stockQty).toBe(24);

      // Duplicate receive must fail with 409
      const dupReceive = await request(app)
        .post('/api/v1/purchases/pur_2/receive')
        .set('Authorization', `Bearer ${invToken}`)
        .send({
          receivedLines: [{ productId: 'prd_10', receivedQty: 24 }],
        });
      expect(dupReceive.status).toBe(409);
    });
  });

  describe('Atomic Billing, Idempotency, Concurrency, PDF & Void', () => {
    it('blocks billing when taxConfigured is false, and enforces inactive product check', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // Inactive product prd_20 blocked
      const inactiveAttempt = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          idempotencyKey: 'idem-inactive-prod',
          items: [{ productId: 'prd_20', qty: 1 }],
          discountPercent: 0,
          paymentMethod: 'cash',
          cashOrDigitalPaidAmount: 0,
        });
      expect(inactiveAttempt.status).toBe(400);

      // Disable tax configuration
      await request(app)
        .patch('/api/v1/settings')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ taxConfigured: false });

      const blockedBill = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          idempotencyKey: 'idem-tax-disabled',
          items: [{ productId: 'prd_1', qty: 1 }],
          discountPercent: 0,
          paymentMethod: 'cash',
          cashOrDigitalPaidAmount: 0,
        });
      expect(blockedBill.status).toBe(400);
      expect(blockedBill.body.code).toBe('TAX_NOT_CONFIGURED');
    });

    it('commits bill atomically, handles idempotency replay, generates PDF, processes outbox, and voids with reversal', async () => {
      const cashierToken = await loginAs('amit@annapurnamart.in', 'cashier123');
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // prd_9 has stockQty=9, lowStockThreshold=8 -> selling 2 drops it to 7 (triggers low stock outbox)
      const billPayload = {
        idempotencyKey: 'idem-sale-001',
        items: [{ productId: 'prd_9', qty: 2 }],
        discountPercent: 5,
        paymentMethod: 'partial',
        cashOrDigitalPaidAmount: 200,
        customerId: 'cust_1',
      };

      const createRes = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send(billPayload);

      expect(createRes.status).toBe(201);
      const inv = createRes.body.data;
      expect(inv.invoiceNo).toBe('AKM-26-1006');
      expect(inv.grandTotal).toBe(541.5); // 285*2 = 570 * 0.95 = 541.50
      expect(inv.paidAmount).toBe(200);
      expect(inv.creditAmount).toBe(341.5);

      const prodAfterSale = await ProductModel.findById('prd_9').exec();
      expect(prodAfterSale?.stockQty).toBe(7);

      // Idempotency replay returns 200 and same invoice without second stock decrement
      const replayRes = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send(billPayload);
      expect(replayRes.status).toBe(200);
      expect(replayRes.body.data.invoiceNo).toBe('AKM-26-1006');

      const prodAfterReplay = await ProductModel.findById('prd_9').exec();
      expect(prodAfterReplay?.stockQty).toBe(7);

      // Process outbox -> InvoiceCompleted creates & processes StockThresholdReached
      await processPendingOutboxEvents();
      await processPendingOutboxEvents();
      const outboxEvents = await OutboxEventModel.find({ shopId: 'shop_annapurna' }).exec();
      expect(outboxEvents.some((e) => e.eventType === 'InvoiceCompleted' && e.status === 'completed')).toBe(true);
      expect(outboxEvents.some((e) => e.eventType === 'StockThresholdReached' && e.status === 'completed')).toBe(true);

      // Download PDF
      const pdfRes = await request(app)
        .get(`/api/v1/invoices/${inv.id}/pdf?format=thermal80`)
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(pdfRes.status).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      expect(pdfRes.body.toString('utf8', 0, 5)).toBe('%PDF-');

      // Check customer ledger balance increased (cust_1 started at 720 -> 720 + 341.50 = 1061.50)
      const ledgerBeforeVoid = await request(app)
        .get('/api/v1/customers/cust_1/ledger')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ledgerBeforeVoid.body.data.balance).toBe(1061.5);

      // Void invoice as owner
      const voidRes = await request(app)
        .post(`/api/v1/invoices/${inv.id}/void`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ reason: 'Customer returned items at counter' });
      expect(voidRes.status).toBe(200);
      expect(voidRes.body.data.status).toBe('voided');

      const prodAfterVoid = await ProductModel.findById('prd_9').exec();
      expect(prodAfterVoid?.stockQty).toBe(9);

      const ledgerAfterVoid = await request(app)
        .get('/api/v1/customers/cust_1/ledger')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ledgerAfterVoid.body.data.balance).toBe(720);
    });

    it('prevents concurrent overselling of the last available stock', async () => {
      const cashierToken = await loginAs('amit@annapurnamart.in', 'cashier123');
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // prd_6 has 4 units left. Submit two concurrent bills each requesting 3 units!
      const [res1, res2] = await Promise.all([
        request(app)
          .post('/api/v1/invoices')
          .set('Authorization', `Bearer ${cashierToken}`)
          .send({
            idempotencyKey: 'idem-concurrent-a',
            items: [{ productId: 'prd_6', qty: 3 }],
            discountPercent: 0,
            paymentMethod: 'cash',
            cashOrDigitalPaidAmount: 0,
          }),
        request(app)
          .post('/api/v1/invoices')
          .set('Authorization', `Bearer ${ownerToken}`)
          .send({
            idempotencyKey: 'idem-concurrent-b',
            items: [{ productId: 'prd_6', qty: 3 }],
            discountPercent: 0,
            paymentMethod: 'cash',
            cashOrDigitalPaidAmount: 0,
          }),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([201, 409]);

      const oilAfter = await ProductModel.findById('prd_6').exec();
      expect(oilAfter?.stockQty).toBe(1);
    });
  });

  describe('Customers, Udhaar, Reports, Staff Lifecycle & Backups', () => {
    it('enforces udhaar overpayment guard, deactivated customer check, and duplicate phone policy', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // Duplicate phone blocked
      const dupCust = await request(app)
        .post('/api/v1/customers')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Duplicate Meera', phone: '9823114455', creditLimit: 5000 });
      expect(dupCust.status).toBe(409);

      // Deactivated customer cust_5 blocked for credit sale
      const deactCredit = await request(app)
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          idempotencyKey: 'idem-deact-cust',
          items: [{ productId: 'prd_1', qty: 1 }],
          discountPercent: 0,
          paymentMethod: 'credit',
          cashOrDigitalPaidAmount: 0,
          customerId: 'cust_5',
        });
      expect(deactCredit.status).toBe(400);

      // Overpayment above cust_1 balance (720) rejected
      const overpay = await request(app)
        .post('/api/v1/customers/cust_1/repayments')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ amount: 1000, method: 'upi' });
      expect(overpay.status).toBe(400);

      // Valid partial repayment (500) succeeds
      const repay = await request(app)
        .post('/api/v1/customers/cust_1/repayments')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ amount: 500, method: 'upi', note: 'GPay' });
      expect(repay.status).toBe(201);
      expect(repay.body.data.balance).toBe(220);
    });

    it('serves reconciled dashboard, reports, CSV export, staff revocation, and backups', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');
      const cashierToken = await loginAs('amit@annapurnamart.in', 'cashier123');

      const dash = await request(app)
        .get('/api/v1/dashboard?range=7d')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(dash.status).toBe(200);
      expect(dash.body.data.salesTotal).toBe(3600); // inv_1001 (2880) + inv_1002 (720)
      expect(dash.body.data.outstandingUdhaarTotal).toBe(2100); // cust_2 (1380) + cust_1 (720)

      const csvRes = await request(app)
        .get('/api/v1/reports/export?type=sales&days=30')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['content-type']).toContain('text/csv');
      expect(csvRes.text).toContain('AKM-26-1001');

      // Deactivate cashier mem_3 -> active cashier session immediately revoked
      const deactRes = await request(app)
        .patch('/api/v1/staff/memberships/mem_3/toggle-status')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(deactRes.status).toBe(200);

      const revokedCheck = await request(app)
        .get('/api/v1/products')
        .set('Authorization', `Bearer ${cashierToken}`);
      expect(revokedCheck.status).toBe(401);

      // Manual backup, checksum restore drill & download
      const bkp = await request(app)
        .post('/api/v1/backups')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(bkp.status).toBe(201);
      expect(bkp.body.data.storageRef).toContain('local://shop_annapurna/');
      expect(bkp.body.data.checksumSha256).toBeTruthy();

      const verify = await request(app)
        .post(`/api/v1/backups/${bkp.body.data.id}/verify-restore`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(verify.status).toBe(200);
      expect(verify.body.data.verifiedAt).toBeTruthy();

      const dl = await request(app)
        .get(`/api/v1/backups/${bkp.body.data.id}/download`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(dl.status).toBe(200);
      const parsedSnapshot = JSON.parse(dl.text);
      expect(parsedSnapshot.shopId).toBe('shop_annapurna');
      expect(parsedSnapshot.collections.products.length).toBeGreaterThan(0);

      // Staff invitation single-use token acceptance flow
      const invRes = await request(app)
        .post('/api/v1/staff/invitations')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Neha Kulkarni',
          email: 'neha@annapurnamart.in',
          phone: '9822099887',
          role: 'manager',
        });
      expect(invRes.status).toBe(201);
      const inviteToken = invRes.body.data.token as string;

      const acceptRes = await request(app)
        .post('/api/v1/staff/invitations/accept-token')
        .send({ token: inviteToken, password: 'nehaPassword123' });
      expect(acceptRes.status).toBe(201);
      expect(acceptRes.body.data.membership.role).toBe('manager');

      // Single-use: reusing token fails
      const reuseRes = await request(app)
        .post('/api/v1/staff/invitations/accept-token')
        .send({ token: inviteToken, password: 'nehaPassword123' });
      expect(reuseRes.status).toBe(400);

      // New staff member can sign in with chosen password
      const nehaToken = await loginAs('neha@annapurnamart.in', 'nehaPassword123');
      expect(nehaToken).toBeTruthy();
    });

    it('supports purchase creation/cancellation, customer deactivation, and all report endpoints', async () => {
      const ownerToken = await loginAs('rajesh@annapurnamart.in', 'owner123');

      // Create draft purchase & cancel it
      const poCreate = await request(app)
        .post('/api/v1/purchases')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          supplierId: 'sup_1',
          lines: [{ productId: 'prd_1', orderedQty: 5, unitCost: 240 }],
          notes: 'Test PO',
        });
      expect(poCreate.status).toBe(201);
      expect(poCreate.body.data.status).toBe('draft');

      const poCancel = await request(app)
        .post(`/api/v1/purchases/${poCreate.body.data.id}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(poCancel.status).toBe(200);
      expect(poCancel.body.data.status).toBe('cancelled');

      // Deactivate customer cust_1 preserves ledger balance
      const toggleCust = await request(app)
        .patch('/api/v1/customers/cust_1/toggle-active')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(toggleCust.status).toBe(200);
      expect(toggleCust.body.data.active).toBe(false);

      const ledgerAfterDeact = await request(app)
        .get('/api/v1/customers/cust_1/ledger')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ledgerAfterDeact.status).toBe(200);
      expect(ledgerAfterDeact.body.data.balance).toBe(720);

      // Reports endpoints & query validation
      const [salesRep, payRep, invRep, marginRep, badRep] = await Promise.all([
        request(app).get('/api/v1/reports/sales?days=30').set('Authorization', `Bearer ${ownerToken}`),
        request(app).get('/api/v1/reports/payments?days=30').set('Authorization', `Bearer ${ownerToken}`),
        request(app).get('/api/v1/reports/inventory').set('Authorization', `Bearer ${ownerToken}`),
        request(app).get('/api/v1/reports/margin?days=30').set('Authorization', `Bearer ${ownerToken}`),
        request(app).get('/api/v1/reports/sales?days=invalid').set('Authorization', `Bearer ${ownerToken}`),
      ]);
      expect(salesRep.status).toBe(200);
      expect(payRep.status).toBe(200);
      expect(invRep.status).toBe(200);
      expect(marginRep.status).toBe(200);
      expect(badRep.status).toBe(400);
    });
  });
});
