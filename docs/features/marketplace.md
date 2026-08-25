# Marketplace

## Purpose

Public catalog surfaces: home, search, product/store views, offers, delivery-related helpers, and pickup-point listing for checkout flows.

## Location

- `src/marketplace/`
- `src/pickup-points/`

## Audience + auth

Public and optional buyer JWT (`OptionalJwtAuthGuard` where personalization applies). Pickup points used by buyer checkout.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Marketplace root | `/marketplace` |
| Home | `/marketplace/home` |
| Search | `/marketplace/search` |
| Offers | `/marketplace/offers` |
| Pickup points | `/pickup-points` |

## Dependencies

Prisma; product/catalog data; offers cleanup jobs (see cron docs); optional auth.

## Related docs

- [MARKETPLACE_API_DOCUMENTATION.md](../MARKETPLACE_API_DOCUMENTATION.md)
- [MARKETPLACE_HOME_API_DOCUMENTATION.md](../MARKETPLACE_HOME_API_DOCUMENTATION.md)
- [MARKETPLACE_SEARCH_API_DOCUMENTATION.md](../MARKETPLACE_SEARCH_API_DOCUMENTATION.md)
- [offer.md](../offer.md)
- [OFFER_CLEANUP_DOCUMENTATION.md](../OFFER_CLEANUP_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — controllers/services/dto present; no ecommerce product parent wrapping marketplace + pickup. Migration: keep route prefixes; consider a buyer-commerce parent module for AppModule cleanup. See [MIGRATION.md](../MIGRATION.md).
