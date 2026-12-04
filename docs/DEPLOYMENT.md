# Deployment & Operations

## Environment Variables (`backend/.env`)
See `backend/.env.example` for all keys:
- `NODE_ENV`: `development` | `test` | `production`
- `PORT`: `4000`
- `MONGODB_URI`: MongoDB replica set connection string (e.g., `mongodb://127.0.0.1:27017/shopkeeper_ms?replicaSet=rs0`)
- `JWT_ACCESS_SECRET`: High-entropy secret (>= 32 chars)
- `JWT_ACCESS_TTL`: `15m`
- `SESSION_TTL_HOURS`: `8`
- `CORS_ORIGIN`: Allowed frontend origin (e.g., `http://localhost:3000`)
- `ENABLE_DEMO_AUTH`: `true` in local dev only; `false` in production
- `LOG_LEVEL`: `info` | `debug` | `warn` | `error`
- `BCRYPT_ROUNDS`: `10` (prod) / `4` (test)

## Local Development (MongoDB Replica Set)
1. Start `mongod` with `--replSet rs0` and initiate `rs.initiate()`.
2. Copy `backend/.env.example` to `backend/.env`.
3. Install backend deps: `cd backend && npm install`.
4. Seed initial shops/demo users/catalog: `npm run seed`.
5. Run API + outbox worker: `npm run dev`.
6. Run tests: `npm test`.

## Production Commands
- Build: `npm run build` (`tsc`)
- Start: `npm start` (`node dist/server.js`)
- Health checks:
  - `GET /` and `GET /healthz` (liveness)
  - `GET /readyz` (readiness: verifies MongoDB connection + replica set ping)

## Render Deployment Settings
- **Root Directory**: `backend`
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start` (do **not** use `npm run dev` in production)
- **Health Check Path**: `/healthz`
- **Required Environment Variables**:
  - `NODE_ENV=production`
  - `MONGODB_URI` (MongoDB Atlas replica-set URI, e.g. `mongodb+srv://...`)
  - `JWT_ACCESS_SECRET` (random secret >= 32 characters; required in production)
  - `CORS_ORIGIN` (frontend origin URL, e.g. `https://your-app.onrender.com`)
  - `ENABLE_DEMO_AUTH=false`
