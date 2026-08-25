# Seller auth

## Purpose

Seller (partner) signup/login, OTP verification, and seller JWT issuance for the ecommerce seller hub.

## Location

`src/partners-auth/ecommerce/`

## Audience + auth

Seller. Exports `SellerJwtAuthGuard` and related strategies used by seller modules.

## Module / route prefixes

- Module: `EcommerceAuthModule`
- Prefix: `/partners/ecommerce/auth`

## Dependencies

Prisma; SMS/email OTP; JWT config; cross-checks against buyer identity where registration rules require it.

## Related docs

- [SELLER_API_DOCUMENTATION.md](../SELLER_API_DOCUMENTATION.md)
- [SELLER_PROCESS_DOCUMENTATION.md](../SELLER_PROCESS_DOCUMENTATION.md)

## Architecture notes

**Status:** legacy — channel-prefixed `ecommerce/` nesting. Migration Wave 3: flatten toward `src/{seller-product}/auth/` (or similar) without mixing buyer `AuthModule`. Keep guard exports stable for dependent modules. See [MIGRATION.md](../MIGRATION.md).
