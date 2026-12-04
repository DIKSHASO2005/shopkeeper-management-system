# Architecture Decision Log

## DEC-001
- **Decision**: Implement the backend in TypeScript inside `backend/` as an independent Node.js/Express workspace with its own `package.json`, `tsconfig.json`, and Vitest/Supertest suite.
- **Why**: The existing frontend and domain types (`src/types/domain.ts`) are TypeScript; keeping `backend/` isolated avoids polluting Vite frontend dependencies while sharing exact domain semantics and strict type safety.
- **Alternatives considered**: Plain `.js` in `backend/` or mixing backend dependencies into root `package.json`.
- **Impact**: Clean separation of build/test pipelines; root frontend can proxy `/api/v1` to `backend` (port 4000).
- **Date**: 2026-12-04

## DEC-002
- **Decision**: Use MongoDB Replica Set with Mongoose ODM, shared collections, and mandatory `shopId` on every tenant-owned document.
- **Why**: Explicitly mandated by PRD §1.1 and Architecture §3, §6. Replica set enables multi-document ACID transactions for atomic billing, stock decrement, and credit ledger updates.
- **Alternatives considered**: PostgreSQL/MySQL or standalone MongoDB without transactions.
- **Impact**: Requires MongoDB running with `--replSet rs0` (single-node replica set in local dev/test, managed replica set in prod).
- **Date**: 2026-12-04

## DEC-003
- **Decision**: Use hybrid JWT Access Token (15m, Bearer header or HttpOnly cookie) + opaque Refresh Token backed by a server-side `sessions` collection (`expiresAt`, `locked`, `revokedAt`).
- **Why**: Satisfies stateless-friendly API calls while guaranteeing immediate session revocation on logout, staff deactivation, role changes, and shared-counter lock/unlock (FR-AUTH-02, FR-AUTH-03, FR-EMP-01, FR-ROLE-02).
- **Alternatives considered**: Pure stateless JWT (cannot immediately revoke deactivated staff or counter lock).
- **Impact**: `authenticate` middleware verifies JWT signature AND checks active `Session` + active `User` + active `Membership`.
- **Date**: 2026-12-04

## DEC-004
- **Decision**: Embed `lines: InvoiceLine[]` inside `invoices` document (preserving exact frontend `Invoice` shape) while keeping `payments`, `creditLedgerEntries`, and `stockMovements` in their own indexed tenant-scoped collections.
- **Why**: Frontend expects `invoice.lines` directly on every `Invoice` object, and an immutable grocery receipt typically has 1–100 lines well within MongoDB's 16MB limit; separating `payments`, `creditLedgerEntries`, and `stockMovements` enables efficient independent queries, pagination, and append-only ledgers.
- **Alternatives considered**: Separate `invoiceLines` collection requiring `$lookup` on every invoice read.
- **Impact**: Simpler, faster atomic checkout and invoice reads; preserves exact compatibility with frontend types.
- **Date**: 2026-12-04

## DEC-005
- **Decision**: Use an atomic counter field `settings.nextInvoiceSeq` on the `Shop` document (incremented via `$inc` inside the checkout MongoDB transaction) to allocate gap-free sequential `invoiceNo` (`{invoicePrefix}-{seq}`).
- **Why**: Prevents duplicate invoice numbers under concurrent cashier submissions (FR-BILL-06).
- **Alternatives considered**: Separate `counters` collection or timestamp-based numbers.
- **Impact**: Concurrent checkouts on the same shop serialize cleanly on the shop sequence update inside the transaction.
- **Date**: 2026-12-04

## DEC-006
- **Decision**: Gate demo quick-login (`POST /api/v1/auth/demo-login`) behind `ENABLE_DEMO_AUTH=true` (never enabled in production). Standard `POST /api/v1/auth/login` uses `bcryptjs` password verification for all environments.
- **Why**: Matches `AuthScreen.tsx`'s RBAC quick-switcher for local testing/demo without weakening production authentication security.
- **Alternatives considered**: Removing quick-login entirely or allowing passwordless role switching in production.
- **Impact**: Production builds reject demo-login with `403`/`404`; dev/demo works seamlessly.
- **Date**: 2026-12-04

## DEC-007
- **Decision**: Implement server-side PDF generation via `pdfkit` (`GET /api/v1/invoices/:id/pdf` supporting `?format=thermal80|a4`) and keep WhatsApp sharing as a client-side `wa.me` hand-off with server-side status tracking (`PATCH /api/v1/invoices/:id/whatsapp-share`).
- **Why**: Aligns with PRD §16 & Architecture §8 MVP scope (no external WhatsApp Business API vendor selected yet; invoice always remains saved).
- **Alternatives considered**: Puppeteer/headless Chrome (heavy memory footprint) or external PDF API.
- **Impact**: Lightweight, fast, offline-capable PDF generation with zero third-party vendor dependency.
- **Date**: 2026-12-04

## DEC-008
- **Decision**: Use cursor/page-based pagination (`page`, `limit` with default 50, max 200) on list endpoints, while returning full arrays or paginated `items` + `pagination` metadata consistently.
- **Why**: Keeps counter POS product search and invoice/audit history fast up to 10,000+ SKUs per shop (NFR-PERF-02).
- **Alternatives considered**: Unbounded `find()` queries.
- **Impact**: Prevents memory spikes and keeps API responses under p95 targets.
- **Date**: 2026-12-04

## DEC-009
- **Decision**: Keep all resource IDs as string IDs (`id` field mapped cleanly alongside MongoDB `_id` or string `_id` / `id` virtual) and use `round2` half-up arithmetic consistent with frontend `src/utils/format.ts`.
- **Why**: Ensures 100% compatibility with existing frontend `domain.ts` interfaces and seed data IDs (`shop_annapurna`, `prd_1`, `inv_1001`, etc.).
- **Alternatives considered**: Pure ObjectId strings breaking existing seed references.
- **Impact**: Seamless migration of seed data and frontend state.
- **Date**: 2026-12-04
