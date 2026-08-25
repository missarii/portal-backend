# Buyer auth

## Purpose

Buyer signup, login, OTP/SMS flows, social login hooks, and JWT issuance for marketplace clients.

## Location

`src/auth/`

## Audience + auth

Buyer. Guards and strategies live here (`JwtAuthGuard`, `OptionalJwtAuthGuard`) and are reused by other buyer modules.

## Module / route prefixes

- Module: `AuthModule`
- Prefix: `/auth`

## Dependencies

Prisma; SMS gateway; JWT/`ConfigService`; used by profile, cart, orders, Portal Business media/registration, and other buyer-scoped modules.

## Related docs

- [API_DOCUMENTATION.md](../API_DOCUMENTATION.md)
- [SOCIAL_AUTH_API_DOCUMENTATION.md](../SOCIAL_AUTH_API_DOCUMENTATION.md)
- [SMS_GATEWAY_INTEGRATION.md](../SMS_GATEWAY_INTEGRATION.md)
- [POSTMAN_TESTING_GUIDE.md](../POSTMAN_TESTING_GUIDE.md)

## Architecture notes

**Status:** partial — feature uses `controllers/` / `services/` / `dto/` but is not under a product parent. Migration: keep as shared buyer-auth capability or nest under a future buyer product root; do not mix seller auth here. See [MIGRATION.md](../MIGRATION.md).
