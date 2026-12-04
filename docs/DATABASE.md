# Database Design (MongoDB + Mongoose)

All tenant-owned collections include mandatory `shopId: string` (indexed as the leading field of compound indexes). No hard deletion is permitted on financial, stock, or audit records.

## 1. Platform Collections

### `users`
- `_id` (string), `name` (string, required), `email` (string, required, unique lowercase), `phone` (string, required, unique), `passwordHash` (string, required, `select: false`), `status` (`'active' | 'deactivated'`), `failedLoginAttempts` (number), `lockedUntil` (Date?), `timestamps`
- Indexes: `{ email: 1 }` unique, `{ phone: 1 }` unique

### `shops`
- `_id` (string), `name` (string, required), `status` (`'active' | 'suspended' | 'closed'`), `settings` (embedded `ShopSettings`: `shopName`, `tagline`, `address`, `city`, `phone`, `gstin`, `timezone`, `currencySymbol`, `invoicePrefix`, `nextInvoiceSeq`, `taxConfigured`, `taxMode`, `printFormat`, `allowGuestCashSales`, `allowAdvanceCredit`, `duplicatePhonePolicy`, `roleDiscountLimits`), `timestamps`

### `memberships`
- `_id` (string), `userId` (string, ref `User`), `shopId` (string, ref `Shop`), `role` (`'owner' | 'manager' | 'cashier' | 'inventory'`), `status` (`'active' | 'deactivated'`), `invitedAt` (Date), `timestamps`
- Indexes: `{ userId: 1, shopId: 1 }` unique, `{ shopId: 1, status: 1 }`

### `sessions`
- `_id` (string), `userId` (string), `shopId` (string), `refreshTokenHash` (string), `locked` (boolean), `expiresAt` (Date), `revokedAt` (Date?), `userAgent` (string?), `ipAddress` (string?), `timestamps`
- Indexes: `{ userId: 1, shopId: 1, revokedAt: 1 }`, `{ expiresAt: 1 }` (TTL index for expired cleanup after retention)

### `subscriptions`
- `_id` (string), `shopId` (string, unique), `planName` (string), `planCode` (`'starter' | 'growth' | 'pro'`), `priceMonthlyInr` (number), `billingCycle` (`'monthly' | 'annual'`), `status` (`'active' | 'grace' | 'suspended'`), `currentPeriodStart` (Date), `currentPeriodEnd` (Date), `graceUntil` (Date?), `timestamps`
- Indexes: `{ shopId: 1 }` unique

## 2. Tenant-Scoped Collections (Mandatory `shopId`)

### `staffInvitations`
- `_id`, `shopId`, `name`, `email`, `phone`, `role`, `tokenHash` (or unique `token`), `expiresAt`, `status` (`'pending' | 'accepted' | 'expired' | 'revoked'`), `invitedByUserId`
- Indexes: `{ shopId: 1, email: 1, status: 1 }`, `{ token: 1 }` unique

### `categories`
- `_id`, `shopId`, `name`, `description`
- Indexes: `{ shopId: 1, name: 1 }` unique (case-insensitive collation or normalized `nameLower`)

### `products`
- `_id`, `shopId`, `productCode`, `barcode`, `name`, `categoryId`, `unit`, `sellingPrice` (>=0), `costPrice` (>=0?), `taxSlab` (`0 | 5 | 12 | 18`), `stockQty` (>=0), `lowStockThreshold` (>=0), `active` (boolean), `updatedAt`
- Indexes:
  - `{ shopId: 1, productCode: 1 }` unique
  - `{ shopId: 1, active: 1, name: 1 }`
  - `{ shopId: 1, barcode: 1 }`

### `customers`
- `_id`, `shopId`, `name`, `phone`, `address`, `notes`, `creditLimit` (>=0), `active` (boolean), `createdAt`
- Indexes: `{ shopId: 1, phone: 1 }`, `{ shopId: 1, active: 1, name: 1 }`

### `invoices`
- `_id`, `shopId`, `invoiceNo`, `idempotencyKey`, `customerId`?, `customerNameSnapshot`, `customerPhoneSnapshot`?, `lines` (array of immutable `InvoiceLine` snapshots), `subtotal`, `discountPercent`, `discountAmount`, `discountActorName`?, `cgstAmount`, `sgstAmount`, `taxTotal`, `taxModeSnapshot`, `grandTotal`, `paidAmount`, `creditAmount`, `paymentMethod`, `status` (`'completed' | 'voided'`), `voidReason`?, `voidedAt`?, `voidedBy`?, `cashierId`, `cashierName`, `createdAt`, `whatsappShareStatus`
- Indexes:
  - `{ shopId: 1, invoiceNo: 1 }` unique
  - `{ shopId: 1, idempotencyKey: 1 }` unique
  - `{ shopId: 1, createdAt: -1 }`
  - `{ shopId: 1, customerId: 1, createdAt: -1 }`

### `payments`
- `_id`, `shopId`, `invoiceId`?, `customerId`?, `method` (`'cash' | 'upi' | 'card'`), `amount` (>0), `kind` (`'sale_payment' | 'credit_repayment'`), `reference`, `occurredAt`, `actorId`, `actorName`
- Indexes: `{ shopId: 1, occurredAt: -1 }`, `{ shopId: 1, customerId: 1, occurredAt: -1 }`

### `creditLedgerEntries` (Append-Only)
- `_id`, `shopId`, `customerId`, `invoiceId`?, `paymentId`?, `reference`, `type` (`'credit_charge' | 'repayment' | 'reversal'`), `amount`, `resultingBalance`, `paymentMethod`?, `note`?, `actorId`, `actorName`, `occurredAt`
- Indexes: `{ shopId: 1, customerId: 1, occurredAt: -1 }`, `{ shopId: 1, occurredAt: -1 }`

### `stockMovements` (Append-Only)
- `_id`, `shopId`, `productId`, `productNameSnapshot`, `type` (`'opening_stock' | 'sale' | 'purchase_receipt' | 'manual_adjustment' | 'void_reversal'`), `qtyDelta`, `beforeQty`, `afterQty`, `referenceType`, `referenceId`, `reason`?, `actorId`, `actorName`, `occurredAt`
- Indexes: `{ shopId: 1, productId: 1, occurredAt: -1 }`, `{ shopId: 1, occurredAt: -1 }`

### `suppliers`
- `_id`, `shopId`, `name`, `contactName`, `phone`, `gstin`?, `address`?, `active`
- Indexes: `{ shopId: 1, active: 1, name: 1 }`

### `purchases`
- `_id`, `shopId`, `purchaseNo`, `supplierId`, `supplierNameSnapshot`, `lines` (`productId`, `productNameSnapshot`, `orderedQty`, `receivedQty`, `unitCost`), `totalCost`, `status` (`'draft' | 'received' | 'cancelled'`), `notes`?, `createdAt`, `receivedAt`?, `actorName`
- Indexes: `{ shopId: 1, purchaseNo: 1 }` unique, `{ shopId: 1, createdAt: -1 }`

### `auditEvents` (Append-Only)
- `_id`, `shopId`, `correlationId`, `actorId`, `actorName`, `actorRole`, `action`, `entityType`, `entityRef`, `summary`, `beforeValue`?, `afterValue`?, `reason`?, `outcome` (`'success' | 'denied' | 'failed'`), `timestamp`
- Indexes: `{ shopId: 1, timestamp: -1 }`, `{ shopId: 1, action: 1, timestamp: -1 }`

### `outboxEvents`
- `_id`, `shopId`, `correlationId`, `eventType` (`'InvoiceCompleted' | 'StockThresholdReached' | 'PurchaseReceived' | 'SubscriptionStatusChanged' | 'BackupFailed'`), `entityType`, `entityId`, `payload` (mixed), `status` (`'pending' | 'processing' | 'completed' | 'dead_letter'`), `attempts`, `maxAttempts`, `nextRetryAt`, `lastError`?, `processedAt`?, `createdAt`
- Indexes: `{ status: 1, nextRetryAt: 1 }`, `{ shopId: 1, createdAt: -1 }`

### `backupRecords`
- `_id`, `shopId`, `timestamp`, `status` (`'completed' | 'failed'`), `storageRef`, `recordCount`, `triggeredBy`, `note`?, `verifiedAt`?
- Indexes: `{ shopId: 1, timestamp: -1 }`
