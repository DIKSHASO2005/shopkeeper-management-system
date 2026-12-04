# Project Context

- **Project Name**: Shopkeeper Management System (SMS)
- **Purpose**: Subscription-based, multi-tenant web application for independent Indian city grocery retailers to manage product catalogues, fast POS billing with configurable GST, immutable invoices/receipts, inventory stock movements, customer udhaar (credit) ledgers, suppliers/purchases, and operational reports.
- **Target Users**:
  - **Owner / Admin**: Full shop configuration, tax/invoice policy, staff & roles, pricing, billing, udhaar, suppliers, reports, subscription & backups.
  - **Manager**: Catalogue, pricing, stock adjustments, purchases, billing, udhaar, and reports (restricted from staff management, subscription, and destructive shop settings).
  - **Cashier**: Fast POS search/billing, permitted discounts, invoice lookup/print/share, customer selection/creation, and credit repayments.
  - **Inventory Staff**: Catalogue read, purchase receiving, and manual stock adjustments with mandatory audit reason.
  - **Credit Customer**: Maintained by shop staff (no self-service login in MVP); receives bills/payment receipts.
- **Core Modules**:
  1. Identity, Sessions & RBAC (`auth`, `memberships`, `invitations`)
  2. Shop & Tenant Settings (`shops`, `subscriptions`, `backups`)
  3. Catalogue & Categories (`products`, `categories`)
  4. POS Billing & Invoices (`invoices`, `payments`, server-side PDF)
  5. Customers & Udhaar Credit Ledger (`customers`, `creditLedgerEntries`)
  6. Inventory & Alerts (`stockMovements`, low-stock/out-of-stock queries)
  7. Suppliers & Purchases (`suppliers`, `purchases`)
  8. Reports & Exports (`sales`, `payments`, `inventory`, `margin`, CSV)
  9. Audit & Outbox Workers (`auditEvents`, `outboxEvents`)
- **Technology Stack**: MERN — MongoDB (Replica Set via Mongoose ODM), Express.js, React 19 + Vite + TypeScript (existing frontend), Node.js v24 + TypeScript (`backend/`).
- **Backend Architecture**: Modular monolith with strict layer separation (`routes -> middlewares -> controllers -> services -> repositories -> models`) plus an outbox-backed asynchronous job processor.
- **Database**: Shared MongoDB database with shared collections and mandatory `shopId` isolation on all tenant-owned documents.
- **Authentication Strategy**: Email/phone + password (`bcryptjs` hashing) issuing short-lived JWT access tokens + opaque refresh/session tokens stored server-side in `sessions` (enabling instant revocation on logout, lock, role change, or deactivation).
- **Authorization Strategy**: Server-derived tenant context (`req.tenant.shopId`) from verified `Membership` + action-based RBAC (`owner`, `manager`, `cashier`, `inventory`), deny by default.
- **Important Integrations**: Server-side PDF generation (`pdfkit`), WhatsApp `wa.me` share hand-off metadata tracking, structured JSON logging.
- **Current Implementation Status**: Frontend prototype in `src/`; persistent `/docs` context complete; modular MERN backend in `backend/` implemented and verified (lint, build, 16 unit/integration tests passing).
- **Current Development Phase**: Backend MVP + Phase 2 Operational Modules Complete (ready for frontend API integration).
- **Important Constraints**:
  - Never trust client-supplied `shopId`, `userId`, `role`, totals, taxes, or invoice numbers.
  - Multi-document billing, voiding, repayment, and purchase receipt must execute inside MongoDB ACID transactions.
  - No hard deletion of financial, stock, or audit records.
  - India-oriented defaults (`INR`, `Asia/Kolkata`, configurable GST inclusive/exclusive).
