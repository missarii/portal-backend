# Buyer account & profile

## Purpose

Buyer profile and personal info, account security (password/OTP), shipping addresses, account summary, and account deletion/anonymization.

## Location

- `src/user-personal-info/`
- `src/user-account-security/`
- `src/user-addresses/`
- `src/buyer-account/`
- `src/account-deletion/`

## Audience + auth

Buyer JWT (`JwtAuthGuard` from `src/auth/`).

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Personal info | `/user-personal-info` |
| Account security | `/user-account-security` |
| Addresses | `/user-addresses` |
| Account summary | `/account` |
| Deletion | `/account/delete` |

## Dependencies

`AuthModule`; Prisma; SMS/OTP where security flows need it; Bull queue for deletion processing; S3 for profile media where used.

## Related docs

- [USER_PROFILE_PHASE1_COMPLETE.md](../USER_PROFILE_PHASE1_COMPLETE.md)
- [ACCOUNT_DELETION_API_DOCUMENTATION.md](../ACCOUNT_DELETION_API_DOCUMENTATION.md)
- [WHATSAPP_INTEGRATION_COMPLETE.md](../WHATSAPP_INTEGRATION_COMPLETE.md)

## Architecture notes

**Status:** mixed — most slices are `partial` (`controllers/` / `services/` / `dto/`); `buyer-account` is **legacy** (flat files at folder root). Wave 1 target: normalize `buyer-account`, then optionally group under one buyer-account product parent. See [MIGRATION.md](../MIGRATION.md).
