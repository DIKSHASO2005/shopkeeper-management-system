# Testing Strategy

- **Runner**: Vitest + Supertest (`npm test` inside `backend/`).
- **Database**: Local MongoDB Replica Set (`rs0`) using an isolated test database (`sms_test_*`) cleaned between test suites.
- **Priority Coverage**:
  1. **Authentication & Sessions**: Valid login, invalid password/unknown account generic error, session expiry (`401`), counter lock/unlock, logout revocation, rate limiting.
  2. **Multi-Tenant Isolation**: Shop A user attempting to read/update/void/download PDF for Shop B products, customers, invoices, purchases, and backups -> `404` + audit event logged.
  3. **RBAC Enforcement**: Cashier attempting `product:price_edit`, `invoice:void`, `stock:adjust`, `staff:manage`, or exceeding cashier discount limit -> `403` + denied audit event.
  4. **Atomic Checkout & Idempotency**:
     - Inclusive & exclusive GST math verification (`0%`, `5%`, `12%`, `18%`).
     - Concurrent/duplicate `idempotencyKey` returns single invoice without double-decrementing stock.
     - Insufficient stock aborts transaction cleanly (no orphan invoice/payment/ledger).
     - Tax config disabled blocks checkout.
     - Invoice void restores stock and reverses customer udhaar balance.
  5. **Udhaar & Inventory**: Overpayment blocked when `allowAdvanceCredit=false`, allowed when `true`; balance reconciles to ledger; purchase draft does not change stock; duplicate purchase receipt blocked.
  6. **PDF & Outbox**: `GET /api/v1/invoices/:id/pdf` returns valid `%PDF-` bytes; outbox processor marks `InvoiceCompleted` / `StockThresholdReached` completed idempotently.
