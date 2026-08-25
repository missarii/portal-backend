# Seller orders

## Purpose

Seller-facing order operations and dropoff-point helpers for fulfillment.

## Location

`src/seller-orders/`

## Audience + auth

Seller JWT.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Orders | `/partners/ecommerce/orders` |
| Dropoff points | `/partners/ecommerce/dropoff-points` |

## Dependencies

Prisma; buyer orders domain data; logistics (Koombiyo) where waybills/pickup apply; seller auth.

## Related docs

- [ORDER_SELLER_API_DOCUMENTATION.md](../ORDER_SELLER_API_DOCUMENTATION.md)
- [ORDER_FLOW_DOCUMENTATION.md](../ORDER_FLOW_DOCUMENTATION.md)
- [KOOMBIYO_INTEGRATION.md](../KOOMBIYO_INTEGRATION.md)

## Architecture notes

**Status:** partial — feature folders present; keep separate from buyer `/purchases`. Migration: may sit under a seller or orders product parent later; do not share controllers across audiences. See [MIGRATION.md](../MIGRATION.md).
