# Security Policy

1. **Authentication & Password Hashing**:
   - Passwords hashed with `bcryptjs` (cost factor 10+ in prod, configurable in test).
   - Never store plaintext passwords or `passwordHashLabel` in MongoDB; never return `passwordHash` in any API response (`select: false` + serializer projection).
   - Generic login failure message (`"Invalid credentials."`) so account existence is never leaked.
2. **Sessions & Tokens**:
   - Short-lived JWT access token (`HS256`, `JWT_ACCESS_SECRET` from env, 15m TTL) + opaque refresh token (`crypto.randomBytes(48)`) hashed (`SHA-256`) in `sessions` collection (8h TTL, rotated on refresh).
   - Refresh token delivered via `HttpOnly`, `SameSite=Lax` (`Secure` in production) cookie, plus JSON body support for API clients.
   - Logout, counter `lock`, staff deactivation, and role updates revoke/update the server-side `Session`.
3. **Authorization & Tenant Isolation**:
   - Server resolves `userId` from verified JWT + active `Session`, then resolves `shopId` and `role` from active `Membership`.
   - Client-supplied `shopId`, `userId`, `role` are never trusted.
   - Deny by default: every protected route uses `requirePermission(...)`.
4. **HTTP & Input Security**:
   - `helmet()` security headers.
   - Strict `cors` origin allowlist from `CORS_ORIGIN`.
   - `express-rate-limit`: tighter rate limit on `/auth/login`, `/auth/unlock`, `/auth/demo-login`, and standard limit on `/api/v1/*`.
   - Strict Zod schema validation on `req.body`, `req.query`, `req.params` (strips unknown keys, rejects prototype-pollution keys and MongoDB operator injection `$`/`.`).
5. **Sensitive Data & Logging**:
   - Never log `password`, `passwordHash`, `authorization` headers, cookies, tokens, or full customer PII in structured logs.
   - Production error responses never include stack traces or internal DB error details.
6. **Secrets**:
   - All secrets loaded via validated `env.ts`; `.env` is gitignored and never committed.
