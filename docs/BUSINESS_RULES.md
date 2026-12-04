# Business Rules

All business rules are enforced server-side in Services (never relying solely on frontend checks).

- **BR-001 (Tenant Isolation)**: Every protected request resolves `shopId` from the user's verified active `Membership` in MongoDB. Any client-supplied `shopId` in body/query/params is ignored or rejected. Cross-tenant record lookups return `404` without revealing foreign existence, and log a security audit event (`security:tenant_isolation_blocked`).
- **BR-002 (RBAC Deny by Default)**: Every route checks action-based permission (`invoice:create`, `product:price_edit`, `stock:adjust`, etc.) against the member's server-side role (`owner`, `manager`, `cashier`, `inventory`). Unauthorized attempts return `403` and append an `AuditEvent` with `outcome: 'denied'`.
- **BR-003 (Tax Setup Gate)**: Bills cannot be completed when `shop.settings.taxConfigured === false` (returns `400` / `TAX_NOT_CONFIGURED`).
- **BR-004 (Active Product & Stock Gate)**: Inactive products (`active === false`) cannot be added to a new bill. Requested line quantities must be positive integers and `<= product.stockQty` inside the checkout transaction.
- **BR-005 (Role Discount Limit)**: Bill `discountPercent` must be `0 <= discountPercent <= shop.settings.roleDiscountLimits[role]`. Exceeding the role limit returns `403` (`DISCOUNT_LIMIT_EXCEEDED`).
- **BR-006 (Authoritative Server Totals)**: Server recomputes `subtotal`, `discountAmount`, `lineSubtotal`, `taxAmount`, `lineTotal`, `cgstAmount`, `sgstAmount`, `taxTotal`, and `grandTotal` using `shop.settings.taxMode` (`inclusive` | `exclusive`) and each product's current `sellingPrice` and `taxSlab`.
- **BR-007 (Idempotent Atomic Checkout)**: `POST /api/v1/invoices` requires `idempotencyKey`. Repeating the same `(shopId, idempotencyKey)` returns the existing committed `Invoice` without creating duplicate invoices, payments, or stock movements.
- **BR-008 (Immutable Invoice & Controlled Void)**: Completed invoices are never edited or deleted. Only `invoice:void` (Owner) may void a `completed` invoice with a mandatory `reason`, restoring product stock (`void_reversal`) and creating a negative `reversal` entry in `creditLedgerEntries`.
- **BR-009 (Customer Credit & Guest Policy)**:
  - Credit (`paymentMethod: 'credit'`) or `partial` bills with `creditAmount > 0` require an `active` customer in the same shop.
  - Pure cash/digital bills without a customer are allowed only if `shop.settings.allowGuestCashSales === true`.
  - Duplicate customer phone handling obeys `shop.settings.duplicatePhonePolicy` (`'block'` returns `409`; `'warn'` permits save).
- **BR-010 (Append-Only Udhaar & Overpayment Guard)**: Customer balance is derived/reconciled from `creditLedgerEntries`. Repayments must be `> 0`. If `amount > currentBalance` and `!shop.settings.allowAdvanceCredit`, repayment is rejected (`400`).
- **BR-011 (Inventory Ledger & Reason)**: Manual stock adjustments require `stock:adjust`, non-negative integer `newQty !== currentQty`, and non-empty `reason`, recording a `manual_adjustment` `StockMovement` and `AuditEvent`.
- **BR-012 (Purchase Receipt Integrity)**: Draft or cancelled purchases never modify stock. Receiving a `draft` purchase transitions it to `received` atomically once, updates `stockQty` + `costPrice`, and records `purchase_receipt` movements. Duplicate receipt is rejected (`409`).
- **BR-013 (Staff Lifecycle & Self-Protection)**: Owners cannot deactivate or change the role of their own active account. Deactivating a staff member or changing their role immediately revokes/invalidates active sessions so permissions take effect immediately.
- **BR-014 (Subscription Awareness)**: Suspended shops block new operational writes except settings/subscription/auth/read operations (configurable grace behavior logged in audit).
