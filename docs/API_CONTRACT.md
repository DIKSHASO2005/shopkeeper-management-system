# API Contract (`/api/v1`)

All protected routes require `Authorization: Bearer <accessToken>` (and/or refresh cookie). Tenant `shopId` is ALWAYS derived from the verified `Membership`—never from client parameters.

## Health
- `GET /healthz` (Public) -> `200 { status: "ok" }`
- `GET /readyz` (Public) -> `200 { status: "ready", db: "connected" }`

## Auth (`/api/v1/auth`)
- `POST /api/v1/auth/login` (Public, rate-limited): `{ emailOrPhone, password }` -> `200 { accessToken, session, user, membership, shop, subscription }`
- `POST /api/v1/auth/demo-login` (Dev-only when `ENABLE_DEMO_AUTH=true`): `{ role }` -> `200` (same shape as `/login`)
- `POST /api/v1/auth/refresh` (Cookie/body `refreshToken`) -> `200 { accessToken, session }`
- `POST /api/v1/auth/logout` (Auth) -> `200 { loggedOut: true }`
- `POST /api/v1/auth/lock` (Auth) -> `200 { session }`
- `POST /api/v1/auth/unlock` (Auth, allows locked session): `{ password }` -> `200 { accessToken, session }`
- `GET /api/v1/auth/me` (Auth) -> `200 { session, user, membership, shop, subscription }`

## Dashboard (`/api/v1/dashboard`)
- `GET /api/v1/dashboard?range=today|7d|30d|all` (Perm: `dashboard:view`) -> `200 { salesTotal, billCount, paymentMix, lowStockCount, outOfStockCount, outstandingUdhaarTotal, customersWithDuesCount, alertProducts, recentBills, recentRepayments }`

## Categories & Products (`/api/v1/categories`, `/api/v1/products`)
- `GET /api/v1/categories` (Perm: `product:read`) -> `200 Category[]`
- `POST /api/v1/categories` (Perm: `category:manage`): `{ name, description? }` -> `201 Category`
- `PATCH /api/v1/categories/:id` (Perm: `category:manage`): `{ name, description? }` -> `200 Category`
- `GET /api/v1/products?q=&categoryId=&status=active|inactive|all&page=&limit=` (Perm: `product:read`) -> `200 { items: Product[], total, page, limit }`
- `GET /api/v1/products/barcode/:code` (Perm: `product:read`) -> `200 Product` | `404`
- `GET /api/v1/products/:id` (Perm: `product:read`) -> `200 Product` | `404`
- `POST /api/v1/products` (Perm: `product:create`): Product payload -> `201 Product`
- `PATCH /api/v1/products/:id` (Perm: `product:update`; price/taxSlab changes require `product:price_edit`) -> `200 Product`
- `PATCH /api/v1/products/:id/toggle-active` (Perm: `product:deactivate`) -> `200 Product`

## Billing & Invoices (`/api/v1/invoices`)
- `GET /api/v1/invoices?q=&status=all|paid|credit|voided&page=&limit=` (Perm: `invoice:read`) -> `200 { items: Invoice[], total, page, limit }`
- `GET /api/v1/invoices/idempotency/:key` (Perm: `invoice:read`) -> `200 Invoice` | `404`
- `GET /api/v1/invoices/:id` (Perm: `invoice:read`) -> `200 Invoice` | `404`
- `POST /api/v1/invoices` (Perm: `invoice:create`): `{ idempotencyKey, items: [{ productId, qty }], discountPercent, paymentMethod, cashOrDigitalPaidAmount, customerId? }` -> `201 Invoice` (or `200` on idempotent replay)
- `POST /api/v1/invoices/:id/void` (Perm: `invoice:void`): `{ reason }` -> `200 Invoice`
- `PATCH /api/v1/invoices/:id/whatsapp-share` (Perm: `invoice:read`): `{ status: 'share_opened' | 'share_cancelled' }` -> `200 Invoice`
- `GET /api/v1/invoices/:id/pdf?format=thermal80|a4` (Perm: `invoice:read`) -> `200 application/pdf`

## Customers & Udhaar (`/api/v1/customers`)
- `GET /api/v1/customers?q=&active=` (Perm: `customer:read`) -> `200 (Customer & { balance: number })[]`
- `POST /api/v1/customers` (Perm: `customer:create`): `{ name, phone, address?, notes?, creditLimit, active? }` -> `201 Customer`
- `PATCH /api/v1/customers/:id` (Perm: `customer:update`) -> `200 Customer`
- `PATCH /api/v1/customers/:id/toggle-active` (Perm: `customer:deactivate`) -> `200 Customer`
- `GET /api/v1/customers/:id/ledger` (Perm: `customer:read`) -> `200 { customer, balance, entries: CreditLedgerEntry[], invoices: Invoice[] }`
- `POST /api/v1/customers/:id/repayments` (Perm: `credit:repay`): `{ amount, method: 'cash'|'upi'|'card', note? }` -> `201 { payment, entry, customer, balance }`

## Inventory (`/api/v1/inventory`)
- `GET /api/v1/inventory/alerts` (Perm: `stock:read`) -> `200 Product[]`
- `GET /api/v1/inventory/movements?productId=&page=&limit=` (Perm: `stock:read`) -> `200 { items: StockMovement[], total, page, limit }`
- `POST /api/v1/inventory/adjust` (Perm: `stock:adjust`): `{ productId, newQty, reason }` -> `200 { product, movement }`

## Suppliers & Purchases (`/api/v1/suppliers`, `/api/v1/purchases`)
- `GET /api/v1/suppliers` (Perm: `supplier:manage` or `purchase:create`) -> `200 Supplier[]`
- `POST /api/v1/suppliers` (Perm: `supplier:manage`) -> `201 Supplier`
- `PATCH /api/v1/suppliers/:id` (Perm: `supplier:manage`) -> `200 Supplier`
- `PATCH /api/v1/suppliers/:id/toggle-active` (Perm: `supplier:manage`) -> `200 Supplier`
- `GET /api/v1/purchases?status=&page=&limit=` (Perm: `purchase:create`) -> `200 { items: Purchase[], total, page, limit }`
- `POST /api/v1/purchases` (Perm: `purchase:create`): `{ supplierId, lines: [{ productId, orderedQty, unitCost }], notes? }` -> `201 Purchase`
- `POST /api/v1/purchases/:id/receive` (Perm: `purchase:receive`): `{ receivedLines: [{ productId, receivedQty }] }` -> `200 Purchase`
- `POST /api/v1/purchases/:id/cancel` (Perm: `purchase:create`) -> `200 Purchase`

## Reports (`/api/v1/reports`)
- `GET /api/v1/reports/sales?days=1|7|30|all` (Perm: `reports:view`)
- `GET /api/v1/reports/payments?days=1|7|30|all` (Perm: `reports:view`)
- `GET /api/v1/reports/inventory` (Perm: `reports:view`)
- `GET /api/v1/reports/margin?days=1|7|30|all` (Perm: `reports:view`)
- `GET /api/v1/reports/export?type=sales|payments|inventory|margin&days=` (Perm: `reports:export`) -> `200 text/csv`

## Staff & Audit (`/api/v1/staff`, `/api/v1/audit-events`)
- `GET /api/v1/staff` (Perm: `staff:manage`) -> `200 { staffMembers, invitations }`
- `POST /api/v1/staff/invitations` (Perm: `staff:manage`): `{ name, email, phone?, role }` -> `201 StaffInvitation`
- `POST /api/v1/staff/invitations/accept-token` (Public, rate-limited): `{ token, password }` -> `201 { user, membership }`
- `POST /api/v1/staff/invitations/:id/accept` (Perm: `staff:manage`, optional `{ password }`) -> `201 { user, membership }`
- `PATCH /api/v1/staff/memberships/:id/role` (Perm: `staff:manage`): `{ role }` -> `200 Membership`
- `PATCH /api/v1/staff/memberships/:id/toggle-status` (Perm: `staff:manage`) -> `200 Membership`
- `GET /api/v1/audit-events?action=&page=&limit=` (Perm: `audit:view`) -> `200 { items: AuditEvent[], total, page, limit }`

## Settings, Subscription & Backups (`/api/v1/settings`, `/api/v1/subscription`, `/api/v1/backups`)
- `GET /api/v1/settings` (Perm: `settings:manage`) -> `200 Shop`
- `PATCH /api/v1/settings` (Perm: `settings:manage`) -> `200 Shop`
- `GET /api/v1/subscription` (Perm: `settings:manage` or `dashboard:view`) -> `200 SubscriptionRecord`
- `PATCH /api/v1/subscription` (Perm: `settings:manage`): `{ planCode, status? }` -> `200 SubscriptionRecord`
- `GET /api/v1/backups` (Perm: `backup:manage`) -> `200 BackupRecord[]`
- `POST /api/v1/backups` (Perm: `backup:manage`) -> `201 BackupRecord`
- `POST /api/v1/backups/:id/verify-restore` (Perm: `backup:manage`) -> `200 BackupRecord`
- `GET /api/v1/backups/:id/download` (Perm: `backup:manage`) -> `200 application/json` (verified snapshot download)
