# Feature inventory

Complete map of Nest feature areas under `src/`. Status meanings: [MIGRATION.md](./MIGRATION.md). Architecture: [ARCHITECTURE.md](./ARCHITECTURE.md). Short sheets: [features/](./features/).

## Buyer

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Buyer auth | `auth/` | Buyer JWT (issues tokens) | partial | [buyer-auth.md](./features/buyer-auth.md) |
| Personal info / profile | `user-personal-info/` | Buyer JWT | partial | [buyer-account.md](./features/buyer-account.md) |
| Account security | `user-account-security/` | Buyer JWT | partial | [buyer-account.md](./features/buyer-account.md) |
| Addresses | `user-addresses/` | Buyer JWT | partial | [buyer-account.md](./features/buyer-account.md) |
| Account summary | `buyer-account/` | Buyer JWT | legacy | [buyer-account.md](./features/buyer-account.md) |
| Account deletion | `account-deletion/` | Buyer JWT | partial | [buyer-account.md](./features/buyer-account.md) |
| Cart | `cart/` | Buyer JWT / guest | partial | [cart-wishlist.md](./features/cart-wishlist.md) |
| Wishlist | `wishlist/` | Buyer JWT | partial | [cart-wishlist.md](./features/cart-wishlist.md) |
| Orders (purchases) | `orders/` | Buyer JWT | partial | [orders.md](./features/orders.md) |
| Marketplace | `marketplace/` | Public / optional JWT | partial | [marketplace.md](./features/marketplace.md) |
| Pickup points | `pickup-points/` | Public / buyer | partial | [marketplace.md](./features/marketplace.md) |

## Seller

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Seller auth | `partners-auth/ecommerce/` | Seller JWT | legacy | [seller-auth.md](./features/seller-auth.md) |
| Registration / KYC | `partner-registration/ecommerce/` | Seller JWT | legacy | [seller-onboarding.md](./features/seller-onboarding.md) |
| Seller account details | `partner-account/ecommerce/seller-details/` | Seller JWT | legacy | [seller-account.md](./features/seller-account.md) |
| Seller account security | `partner-account/ecommerce/account-security/` | Seller JWT | legacy | [seller-account.md](./features/seller-account.md) |
| Seller payments UI APIs | `partner-account/ecommerce/payments/` | Seller JWT | legacy | [seller-account.md](./features/seller-account.md) / [payouts.md](./features/payouts.md) |
| Media center | `media-center/` | Seller JWT | partial | [media-center.md](./features/media-center.md) |
| Products (parent) | `products/` | Seller JWT | partial | [products.md](./features/products.md) |
| Single / variable / wholesale products | `products/*-product/` | Seller JWT | partial | [products.md](./features/products.md) |
| Seller product list/mgmt | `products/seller-products/` | Seller JWT | partial | [products.md](./features/products.md) |
| Stock helpers | `products/stock/`, `products/shared/` | — | partial | [products.md](./features/products.md) |
| Seller orders | `seller-orders/` | Seller JWT | partial | [seller-orders.md](./features/seller-orders.md) |
| Seller hub home | `seller-hub/home/` | Seller JWT | partial | [seller-account.md](./features/seller-account.md) |
| Seller account deletion | `seller-account-deletion/` | Seller JWT | partial | [seller-account.md](./features/seller-account.md) |
| Payouts (background) | `payouts/` | Internal / scheduled | partial | [payouts.md](./features/payouts.md) |

## Admin

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Admin auth | `admin/auth/` | Admin JWT | partial | [admin.md](./features/admin.md) |
| Seller management | `admin/seller-management/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Seller account changes | `admin/seller-account-changes/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Product management | `admin/product-management/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Product rejection reasons | `admin/product-rejection-reasons/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Seller rejection reasons | `admin/rejection-reasons/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Admin master data | `admin/master-data/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Commission rates | `admin/commission-rates/` | Admin JWT + roles | partial | [admin.md](./features/admin.md) |
| Test utils | `admin/test-utils/` | Admin JWT | partial | [admin.md](./features/admin.md) |

## Control panel

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| CP auth | `control-panel/auth/` | CP JWT | partial | [control-panel.md](./features/control-panel.md) |
| CP payouts | `control-panel/payouts/` | CP JWT | partial | [control-panel.md](./features/control-panel.md) / [payouts.md](./features/payouts.md) |

## Logistics

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Koombiyo | `logistics/koombiyo/` | Webhook / internal | partial | [logistics.md](./features/logistics.md) |

## Reference data

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Public master data | `master-data/` | Public | partial | [master-data.md](./features/master-data.md) |

## Product shell (canonical example)

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Portal Business parent | `portal-business/` | — | canonical | [portal-business.md](./features/portal-business.md) |
| Categories | `portal-business/categories/` | Public | canonical | [portal-business.md](./features/portal-business.md) |
| Media | `portal-business/media/` | Buyer JWT | canonical | [portal-business.md](./features/portal-business.md) |
| Registration | `portal-business/registration/` | Buyer JWT | canonical | [portal-business.md](./features/portal-business.md) |
| Internal | `portal-business/internal/` | Internal | canonical | [portal-business.md](./features/portal-business.md) |
| Shared | `portal-business/shared/` | — | canonical | [portal-business.md](./features/portal-business.md) |

## Infra & ops

| Feature | `src/` path | Auth | Status | Detail |
|---------|-------------|------|--------|--------|
| Prisma | `prisma/` | — | — | [infra.md](./features/infra.md) |
| Common (S3, logging, …) | `common/` | — | — | [infra.md](./features/infra.md) |
| Health | `health/` | Public / ops | — | [infra.md](./features/infra.md) |
| Metrics | `metrics/` | Ops / guarded | — | [infra.md](./features/infra.md) |
| Internal tools | `internal/` | Internal | partial | [infra.md](./features/infra.md) |
| App root | `app.module.ts`, `main.ts` | — | — | [ARCHITECTURE.md](./ARCHITECTURE.md) |
