# Products

## Purpose

Seller product creation and management for single, variable, and wholesale variants, plus seller product listing and stock helpers.

## Location

`src/products/`

- Parent: `products.module.ts`
- `single-product/`, `variable-product/`, `wholesale-single-product/`, `wholesale-variable-product/`
- `seller-products/`, `stock/`, `shared/`

## Audience + auth

Seller JWT. Admin review is a separate module (`admin/product-management`).

## Module / route prefixes

| Area | Prefix |
|------|--------|
| Seller product list/mgmt | `/partners/ecommerce/products` |
| Single | `/partners/ecommerce/products/single` |
| Variable | `/partners/ecommerce/products/variable` |
| Wholesale single | `/partners/ecommerce/products/wholesale-single` |
| Wholesale variable | `/partners/ecommerce/products/wholesale-variable` |

## Dependencies

Seller auth; media center / S3; Prisma; master data (categories, brands); admin rejection reasons for review outcomes.

## Related docs

- [PRODUCT_API_DOCUMENTATION.md](../PRODUCT_API_DOCUMENTATION.md)
- [PRODUCT_IMPLEMENTATION_SUMMARY.md](../PRODUCT_IMPLEMENTATION_SUMMARY.md)
- [VARIABLE_PRODUCT_API_DOCUMENTATION.md](../VARIABLE_PRODUCT_API_DOCUMENTATION.md)
- [SELLER_PRODUCT_MANAGEMENT_API_DOCUMENTATION.md](../SELLER_PRODUCT_MANAGEMENT_API_DOCUMENTATION.md)
- [PRODUCT_DRAFT_VS_PUBLISH.md](../PRODUCT_DRAFT_VS_PUBLISH.md)
- [PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md](../PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md)

## Architecture notes

**Status:** partial — already has a parent `ProductsModule` (Wave 2 pattern). Align child folders fully to canonical trio where missing; improve response DTOs on touch. See [MIGRATION.md](../MIGRATION.md).
