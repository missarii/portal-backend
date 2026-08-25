# Seller onboarding

## Purpose

Post-auth KYC / registration steps for sellers: store, business, bank, and address details before (and during) going live.

## Location

`src/partner-registration/ecommerce/`

- `store-details/`
- `business-details/`
- `bank-details/`
- `seller-address-details/`

## Audience + auth

Seller JWT.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Store | `/partners/ecommerce/registration/store` |
| Business details | `/partners/ecommerce/registration/business-details` |
| Bank details | `/partners/ecommerce/registration/bank-details` |
| Address details | `/partners/ecommerce/registration/address-details` |

Each slice is imported as its own Nest module into `AppModule` today.

## Dependencies

Seller auth; Prisma; master data (banks, locations); S3 where document/media upload applies; admin seller-management for review handoff.

## Related docs

- [SELLER_PROCESS_DOCUMENTATION.md](../SELLER_PROCESS_DOCUMENTATION.md)
- [BUSINESS_DETAILS_API_DOCUMENTATION.md](../BUSINESS_DETAILS_API_DOCUMENTATION.md)
- [BUSINESS_DETAILS_IMPLEMENTATION_COMPLETE.md](../BUSINESS_DETAILS_IMPLEMENTATION_COMPLETE.md)
- [BANK_DETAILS_IMPLEMENTATION_COMPLETE.md](../BANK_DETAILS_IMPLEMENTATION_COMPLETE.md)
- [ADDRESS_DETAILS_IMPLEMENTATION_COMPLETE.md](../ADDRESS_DETAILS_IMPLEMENTATION_COMPLETE.md)

## Architecture notes

**Status:** legacy — deep nesting and many leaf AppModule imports. Wave 3: one registration parent module, flatten channel folders, shared helpers under `shared/`. Preserve route prefixes. See [MIGRATION.md](../MIGRATION.md).
