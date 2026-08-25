# Seller account

## Purpose

Post-onboarding seller account: profile/detail slices, account security settings, hub home dashboard, payments-facing seller APIs, and seller account deletion.

## Location

- `src/partner-account/ecommerce/seller-details/` (store, seller-info, company-info, person-in-charge, business-type, bank-details, business-details, address-details, …)
- `src/partner-account/ecommerce/account-security/`
- `src/partner-account/ecommerce/payments/`
- `src/seller-hub/home/`
- `src/seller-account-deletion/`

## Audience + auth

Seller JWT. Some account-change paths interact with admin approval modules.

## Module / route prefixes

| Area | Prefix examples |
|------|-----------------|
| Account slices | `/partners/ecommerce/account/...` |
| Security settings | `/partners/ecommerce/account/settings` |
| Payments | `/partners/ecommerce/payments/...` |
| Hub home | `/partners/ecommerce/home` |
| Deletion | `/partners/ecommerce/account/delete` |

## Dependencies

Seller auth; Prisma; admin seller-account-changes for approvals; commission/payout modules; S3; SMS for security flows.

## Related docs

- [SELLER_ACCOUNT_API_DOCUMENTATION.md](../SELLER_ACCOUNT_API_DOCUMENTATION.md)
- [SELLER_ACCOUNT_SECURITY_API.md](../SELLER_ACCOUNT_SECURITY_API.md)
- [SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md](../SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md)
- [seller-account-complete-flow.md](../seller-account-complete-flow.md)
- [SELLER_HUB_HOME_API.md](../SELLER_HUB_HOME_API.md)
- [PAYMENT_DETAILS_API_DOCUMENTATION.md](../PAYMENT_DETAILS_API_DOCUMENTATION.md)

## Architecture notes

**Status:** legacy — many leaf modules and deep `seller-details` nesting. Wave 3: parent `SellerAccountModule` (or product root), flatten slices, shared helpers. Do not pull admin auth into seller controllers. See [MIGRATION.md](../MIGRATION.md).
