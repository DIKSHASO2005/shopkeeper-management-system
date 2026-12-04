# PROJECT MEMORY

## Current State
- **Backend status**: Complete and production-hardened in `backend/` (`npm run lint`, `npm run build`, 18/18 Vitest tests passing, and live `dist/server.js` HTTP + MongoDB replica-set verification passing).
- **Current module**: Backend completed and verified.
- **Implementation phase**: Complete (ready for optional frontend API wiring).

## Completed
- `/docs/` context system (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`, `MEMORY.md`).
- MongoDB Mongoose models & compound tenant indexes (`User`, `Shop`, `Membership`, `Session`, `Subscription`, `StaffInvitation`, `Category`, `Product`, `Customer`, `Invoice`, `Payment`, `CreditLedgerEntry`, `StockMovement`, `Supplier`, `Purchase`, `AuditEvent`, `OutboxEvent`, `BackupRecord`).
- Shared request pipeline (`requestContext`, `sanitizeInputMiddleware`, `apiRateLimiter`, `authRateLimiter`, `authenticate`, `requirePermission`, `requireActiveSubscription`, `validate`, `errorHandler`).
- Domain services & routes for Auth, Shop Settings/Subscription/Backups (local-disk SHA-256 snapshot + restore verification + download), Staff/Invitations (atomic single-use token accept) & Audit, Catalog (`GET /products/:id` + barcode), Inventory, Suppliers/Purchases (collision-safe PO numbering), Customers/Udhaar, Billing/POS + `pdfkit` PDFs, Dashboard/Reports/CSV (formula-injection safe), and transactional Outbox worker.
- Vite `/api` dev proxy configured in `vite.config.ts`.
- Seed script (`backend/src/scripts/seed.ts`) and unit/integration test suite (`backend/tests/`, 18 passing tests).

## In Progress
- None (all known backend requirements implemented and verified).

## Important Decisions
- `DEC-001`: Backend lives in `backend/` as an independent TypeScript workspace; root Vite React app remains intact.
- `DEC-002`: MongoDB Replica Set (`rs0`) required for multi-document ACID transactions (`commitBill`, `voidInvoice`, `recordRepayment`, `adjustStock`, `receivePurchase`, `createProduct`).
- `DEC-003`: Hybrid JWT access token + MongoDB `sessions` collection for instant revocation on logout, counter lock, role change, or staff deactivation.
- `DEC-006`: `POST /api/v1/auth/demo-login` is gated by `ENABLE_DEMO_AUTH=true` (disabled in production).
- `DEC-007`: HTTP server binds `0.0.0.0:PORT` immediately after env validation (`JWT_ACCESS_SECRET` and `MONGODB_URI` required in `production`) and connects/retries MongoDB asynchronously so PaaS port scans and `/healthz` succeed even while DB warms up (`/readyz` returns `503` until connected).

## Important Constraints
- Never trust client-supplied `shopId`, `userId`, `role`, totals, tax amounts, or invoice numbers.
- Never hard-delete financial, stock, or audit records.
- `ShopSettings.taxConfigured` must be `true` to complete bills.

## Known Issues
- `src/context/StoreContext.tsx` still uses `localStorage` simulation; frontend API client wiring is tracked as optional next step unless requested.
- Local backup storage uses local disk adapter (`BACKUP_DIR`, default `.backups/`) until S3/object storage credentials are configured.

## Next Actions
1. Optional frontend integration: wire `src/context/StoreContext.tsx` calls to `/api/v1/*` via the configured Vite `/api` proxy.
2. Optional production infra: swap `backend/src/integrations/backupStorage.ts` local disk adapter for S3/object storage when credentials are provisioned.

## Important Files
- `backend/src/app.ts` / `backend/src/server.ts`: Express app factory and HTTP + outbox worker entrypoint.
- `backend/src/middlewares/auth.ts`: JWT + Session verification, server-side `shopId` tenant resolver, RBAC guards.
- `backend/src/repositories/tenantRepository.ts`: Mandatory `shopId`-scoped MongoDB repository.
- `backend/src/services/billingService.ts`: Atomic idempotent POS checkout, GST calculation, and void/reversal.
- `backend/src/services/customerService.ts`: Customer CRUD, append-only udhaar ledger, and repayments.
- `backend/src/services/outboxService.ts`: Transactional outbox enqueueing and idempotent retry processor.
- `backend/tests/integration/api.test.ts`: End-to-end API, tenant isolation, RBAC, and concurrency tests.
