# Cart & wishlist

## Purpose

Buyer shopping cart (including guest support and validation) and wishlist with caching.

## Location

- `src/cart/`
- `src/wishlist/`

## Audience + auth

Buyer JWT and/or guest identity (`x-guest-id` for cart). Wishlist typically authenticated buyer.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Cart | `/cart` |
| Wishlist | `/wishlist` |

## Dependencies

Prisma; Redis/Bull for cart validation/cleanup; wishlist Redis cache port/repo (rare abstraction in this codebase); marketplace/product data for line validation.

## Related docs

- [CART_API_DOCUMENTATION.md](../CART_API_DOCUMENTATION.md)
- [QA_CART_VALIDATION_TESTING.md](../QA_CART_VALIDATION_TESTING.md)
- [WISHLIST_API_DOCUMENTATION.md](../WISHLIST_API_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — standard feature folders; wishlist already uses a small repository boundary. Migration: group under a buyer-commerce parent when AppModule is cleaned up; keep response DTO hygiene on touched endpoints. See [MIGRATION.md](../MIGRATION.md).
