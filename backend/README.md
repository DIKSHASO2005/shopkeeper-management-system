# Shopkeeper Management System — Backend API

Production-oriented Node.js + Express + TypeScript + MongoDB (Replica Set) backend for the multi-tenant Shopkeeper Management System.

## Tech Stack
- **Runtime**: Node.js 22+ / TypeScript
- **Framework**: Express 4
- **Database**: MongoDB Replica Set (`mongoose` ODM with ACID transactions)
- **Validation**: `zod`
- **Security**: `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`
- **PDF**: `pdfkit`
- **Testing**: `vitest` + `supertest`

## Project Structure
```text
backend/
├── src/
│   ├── config/          # env, database (transactions), structured logger
│   ├── constants/       # domain types, plan catalog, RBAC permissions matrix
│   ├── controllers/     # HTTP request/response handlers
│   ├── integrations/    # PDF invoice generator
│   ├── jobs/            # transactional outbox worker
│   ├── middlewares/     # auth, tenant resolution, RBAC, validation, rate limit, error handler
│   ├── models/          # Mongoose schemas + tenant compound indexes
│   ├── repositories/    # tenant-scoped repository enforcing shopId
│   ├── routes/          # /api/v1 Express routers
│   ├── scripts/         # database seed script
│   ├── services/        # domain business logic & MongoDB transactions
│   ├── utils/           # errors, IDs, GST/bill math, response envelope
│   ├── validators/      # Zod schemas
│   ├── app.ts           # Express app factory
│   └── server.ts        # HTTP + outbox worker entrypoint
└── tests/
    ├── helpers/         # MongoDB replica set test harness
    ├── unit/            # GST math & RBAC unit tests
    └── integration/     # End-to-end API, isolation, RBAC & concurrency tests
```

## Setup & Commands
1. Copy `backend/.env.example` to `backend/.env` and configure `MONGODB_URI` (replica set) and `JWT_ACCESS_SECRET`.
2. Install dependencies:
   ```bash
   cd backend
   npm install
   ```
3. Seed sample shops & demo users:
   ```bash
   npm run seed
   ```
4. Run locally:
   ```bash
   npm run dev
   ```
5. Build & run production:
   ```bash
   npm run build
   npm start
   ```
6. Run tests:
   ```bash
   npm test
   ```

## Documentation
All persistent architecture, API contracts, database design, security policies, and decisions live in `../docs/`:
- `../docs/API_CONTRACT.md`
- `../docs/ARCHITECTURE.md`
- `../docs/DATABASE.md`
- `../docs/SECURITY.md`
- `../docs/DECISIONS.md`
