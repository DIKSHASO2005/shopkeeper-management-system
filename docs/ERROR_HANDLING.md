# Error Handling Standard

All API errors are handled by a centralized Express error middleware (`middlewares/errorHandler.ts`) and return a uniform JSON envelope:

```json
{
  "success": false,
  "message": "Human-readable error summary",
  "code": "ERROR_CODE",
  "correlationId": "corr_...",
  "errors": [
    { "field": "sellingPrice", "message": "Selling price cannot be negative" }
  ]
}
```

And successful responses use a uniform JSON envelope:

```json
{
  "success": true,
  "data": {},
  "correlationId": "corr_..."
}
```

## Standard Error Codes & HTTP Statuses
- `VALIDATION_ERROR` (`400`): Zod schema or domain input validation failure.
- `UNAUTHORIZED` (`401`): Missing, invalid, or expired token/session (`SESSION_EXPIRED` when locked/expired).
- `FORBIDDEN` (`403`): Missing RBAC permission, discount limit exceeded, deactivated user/shop, or suspended subscription.
- `NOT_FOUND` (`404`): Resource missing or belongs to another shop tenant (never disclose foreign existence).
- `CONFLICT` (`409`): Duplicate SKU/category/phone, insufficient stock at commit, already voided invoice, or already received purchase.
- `RATE_LIMITED` (`429`): Too many auth or API requests.
- `INTERNAL_ERROR` (`500`): Unhandled error; message masked in production (`"Internal server error"`), full detail logged with `correlationId`.
