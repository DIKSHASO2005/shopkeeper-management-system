# Changelog

## [2026-12-04]
- **Added**: Initialized AI context system in `/docs` (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `TODO.md`).
- **Added**: Implemented modular MERN backend in `backend/` with Mongoose replica-set ACID transactions, strict `shopId` tenant isolation, JWT + session-backed auth & counter lock/unlock, action-based RBAC, idempotent POS billing, GST calculation, PDF receipt generation, udhaar credit ledger, stock movements, supplier purchases, reports/CSV export, backups, audit events, and outbox worker.
- **Added**: Unit and integration test suites (`backend/tests/unit` and `backend/tests/integration`) verified against an isolated local MongoDB 8.3 replica set.
- **Fixed & Hardened**: Fixed `createPurchase` PO sequence collision against seeded `PO-26-042`, made staff invitation acceptance atomic and non-overwriting for existing users, added Zod query validation on dashboard/report endpoints, added CSV formula-injection neutralization, updated `API_CONTRACT.md`, and verified live `dist/server.js` boot (18/18 tests passing).
