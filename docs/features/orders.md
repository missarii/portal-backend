# Orders (buyer)

## Purpose

Buyer place/list/cancel purchase flows, order id generation, and expiry-related scheduled work.

## Location

`src/orders/`

## Audience + auth

Buyer JWT.

## Module / route prefixes

- Module: `OrdersModule`
- Prefix: `/purchases` (HTTP path; historical rename from “orders” — see breaking-change note)

## Dependencies

Prisma; cart/checkout inputs; logistics/pickup where fulfillment requires it; cron/queue for expiry; shared order id helpers.

## Related docs

- [ORDER_BUYER_API_DOCUMENTATION.md](../ORDER_BUYER_API_DOCUMENTATION.md)
- [ORDER_FLOW_DOCUMENTATION.md](../ORDER_FLOW_DOCUMENTATION.md)
- [BREAKING_CHANGES_ORDER_RENAME.md](../BREAKING_CHANGES_ORDER_RENAME.md)
- [CRON_JOBS_DOCUMENTATION.md](../CRON_JOBS_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — `controllers/` / `services/` / `dto/` present. Seller-facing order APIs live separately under `seller-orders` — do not merge auth audiences. Migration: product parent for commerce orders optional; preserve `/purchases` unless versioning. See [MIGRATION.md](../MIGRATION.md).
