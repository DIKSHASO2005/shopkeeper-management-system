# System Architecture

## 1. High-Level Topology
Modular Monolith (MERN):
- **Frontend**: React 19 + TypeScript + Vite SPA (`src/`).
- **Backend API**: Node.js + Express.js + TypeScript (`backend/src/`), exposed under `/api/v1`.
- **Database**: MongoDB Replica Set (`mongoose`) using shared collections with mandatory `shopId` tenant partitioning and ACID multi-document transactions.
- **Async Processing**: Transactional Outbox pattern (`outboxEvents` collection) + in-process/standalone worker loop for PDF pre-generation/alerts/report projections/backups.
- **External Integrations (behind adapters)**:
  - PDF Generation (`pdfkit` local stream / private storage adapter).
  - WhatsApp Share (MVP: client-side `wa.me` hand-off + backend share state persistence).
  - Optional Redis cache/rate-limiting deferred until load metrics justify it (Arch §7).

## 2. Request Pipeline
```text
Client (React SPA)
   ↓ HTTPS / JSON (+ HttpOnly Cookie / Bearer JWT)
Express Security & Observability Middlewares
   (helmet, cors, correlationId, structured request logger, rate limiter)
   ↓
authenticate (JWT + active server-side Session + active User verification)
   ↓
resolveTenant (Load active Membership & Shop from DB; never trust client shopId)
   ↓
requirePermission(perm) (Action-based RBAC; audit denied attempts)
   ↓
validate(zodSchema) (Strict body/query/params validation)
   ↓
Controller (HTTP status, request DTO mapping, response envelope)
   ↓
Service (Business rules, server-side calculations, MongoDB transactions, Outbox/Audit)
   ↓
Tenant-Scoped Repository (Mandatory shopId filter on all tenant reads/writes)
   ↓
MongoDB Replica Set (Mongoose Models & Compound Indexes)
```

## 3. Domain Modules (`backend/src/modules` or layered `routes/controllers/services/repositories/models`)
Following the standard layered structure in `backend/src/`:
1. **Auth & Identity**: Login, refresh, logout, session lock/unlock, user/session management.
2. **Shop & Platform Ops**: Shop profile, tax/invoice settings, subscription status/plans, backup/restore verification.
3. **Staff & Audit**: Staff list, single-use invitations, role updates, activation/deactivation, immutable audit log queries.
4. **Catalogue**: Categories, products, barcode/SKU lookup, soft deactivation.
5. **Billing & POS**: Cart validation, authoritative tax/discount calculation, idempotent transactional checkout, invoice lookup, void/reversal, PDF generation, WhatsApp share state.
6. **Customers & Udhaar**: Customer directory, duplicate-phone policy, append-only credit ledger, partial/full repayments, payment history.
7. **Inventory**: Stock movements ledger, manual adjustments, low/out-of-stock alerts.
8. **Suppliers & Purchases**: Supplier directory, draft/received/cancelled purchase orders, transactional stock-in.
9. **Dashboard & Reports**: Reconciled dashboard KPIs, sales/payments/inventory/margin reports, CSV exports.

## 4. Transactional & Outbox Guarantees
- **Checkout (`commitBill`)**, **Invoice Void (`voidInvoice`)**, **Credit Repayment (`recordRepayment`)**, **Stock Adjustment (`adjustStock`)**, and **Purchase Receive (`receivePurchase`)** run inside MongoDB sessions (`withTransaction`).
- Outbox events (`InvoiceCompleted`, `StockThresholdReached`, `PurchaseReceived`, `SubscriptionStatusChanged`) are written inside the same transaction and processed asynchronously with idempotent handlers, bounded retries, and `dead_letter` fallback.
