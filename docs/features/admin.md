# Admin

## Purpose

Admin authentication and operational tools: seller review/management, seller account-change approvals, product review, rejection-reason catalogs, master-data admin, commission rates, and test utilities.

## Location

`src/admin/`

- `auth/`, `seller-management/`, `seller-account-changes/`
- `product-management/`, `product-rejection-reasons/`, `rejection-reasons/`
- `master-data/`, `commission-rates/`, `test-utils/`

## Audience + auth

Admin JWT + `AdminRolesGuard` / `@RequireRoles` where required.

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Auth | `/admin/auth` |
| Sellers | `/admin/sellers` |
| Seller accounts | `/admin/seller-accounts` |
| Products | `/admin/products` |
| Product rejection reasons | `/admin/products/config/rejection-reasons` |
| Seller rejection reasons | `/admin/sellers/config/rejection-reasons` |
| Master data brands | `/admin/master-data/brands` |
| Commission rates | `/admin/commission-rates` |
| Test utils | `/admin/test-utils` |

## Dependencies

Prisma; seller/product modules for review state; crons for auto-revert of account changes; roles from admin auth.

## Related docs

- [ADMIN_API_DOCUMENTATION.md](../ADMIN_API_DOCUMENTATION.md)
- [SELLER_MANAGEMENT_APIS_COMPLETE.md](../SELLER_MANAGEMENT_APIS_COMPLETE.md)
- [SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md](../SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md)
- [ADMIN_PRODUCT_REVIEW_API_DOCUMENTATION.md](../ADMIN_PRODUCT_REVIEW_API_DOCUMENTATION.md)
- [SELLER_RESET_API_DOCUMENTATION.md](../SELLER_RESET_API_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — Wave 4. Prefer consistent `controllers/` / `services/` / `dto/` under each admin feature; optional `AdminModule` parent to slim `AppModule`. Never reuse seller guards here. See [MIGRATION.md](../MIGRATION.md).
