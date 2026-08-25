# Portal Backend Docs

Top-level documentation for this NestJS marketplace API. Start here for architecture, feature inventory, and migration guidance.

## Start here

| Doc | Purpose |
|-----|---------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System overview, audiences, layers, canonical layout |
| [FEATURES.md](./FEATURES.md) | Complete feature inventory mapped to `src/` |
| [MIGRATION.md](./MIGRATION.md) | Playbook to move legacy modules toward canonical architecture |
| [features/](./features/) | Short per-area feature sheets |

Coding conventions for agents and PRs live in [`.cursor/rules/`](../.cursor/rules/). Human docs above mirror the same architecture story.

## Feature sheets

| Area | Sheet |
|------|-------|
| Buyer auth | [features/buyer-auth.md](./features/buyer-auth.md) |
| Buyer account & profile | [features/buyer-account.md](./features/buyer-account.md) |
| Marketplace | [features/marketplace.md](./features/marketplace.md) |
| Cart & wishlist | [features/cart-wishlist.md](./features/cart-wishlist.md) |
| Orders (buyer) | [features/orders.md](./features/orders.md) |
| Seller auth | [features/seller-auth.md](./features/seller-auth.md) |
| Seller onboarding | [features/seller-onboarding.md](./features/seller-onboarding.md) |
| Seller account | [features/seller-account.md](./features/seller-account.md) |
| Products | [features/products.md](./features/products.md) |
| Media center | [features/media-center.md](./features/media-center.md) |
| Seller orders | [features/seller-orders.md](./features/seller-orders.md) |
| Payouts | [features/payouts.md](./features/payouts.md) |
| Admin | [features/admin.md](./features/admin.md) |
| Control panel | [features/control-panel.md](./features/control-panel.md) |
| Logistics | [features/logistics.md](./features/logistics.md) |
| Master data | [features/master-data.md](./features/master-data.md) |
| Portal Business (product shell) | [features/portal-business.md](./features/portal-business.md) |
| Infra & ops | [features/infra.md](./features/infra.md) |

## Legacy API & implementation notes

Older endpoint-level and “implementation complete” markdown remains in this folder for historical detail. Prefer the feature sheets and inventory above for navigation. Grouped index:

### Auth & buyer account

- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- [SOCIAL_AUTH_API_DOCUMENTATION.md](./SOCIAL_AUTH_API_DOCUMENTATION.md)
- [USER_PROFILE_PHASE1_COMPLETE.md](./USER_PROFILE_PHASE1_COMPLETE.md)
- [ACCOUNT_DELETION_API_DOCUMENTATION.md](./ACCOUNT_DELETION_API_DOCUMENTATION.md)
- [SMS_GATEWAY_INTEGRATION.md](./SMS_GATEWAY_INTEGRATION.md)
- [SMS_IMPLEMENTATION_COMPLETE.md](./SMS_IMPLEMENTATION_COMPLETE.md)
- [SMS_TESTING_GUIDE.md](./SMS_TESTING_GUIDE.md)
- [WHATSAPP_INTEGRATION_COMPLETE.md](./WHATSAPP_INTEGRATION_COMPLETE.md)
- [POSTMAN_TESTING_GUIDE.md](./POSTMAN_TESTING_GUIDE.md)
- [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- [PROJECT_SUMMARY.md](./PROJECT_SUMMARY.md) — historical auth-era summary

### Seller onboarding & account

- [SELLER_API_DOCUMENTATION.md](./SELLER_API_DOCUMENTATION.md)
- [SELLER_PROCESS_DOCUMENTATION.md](./SELLER_PROCESS_DOCUMENTATION.md)
- [SELLER_ACCOUNT_API_DOCUMENTATION.md](./SELLER_ACCOUNT_API_DOCUMENTATION.md)
- [SELLER_ACCOUNT_SECURITY_API.md](./SELLER_ACCOUNT_SECURITY_API.md)
- [SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md](./SELLER_ACCOUNT_UPDATE_APPROVAL_DOCUMENTATION.md)
- [seller-account-complete-flow.md](./seller-account-complete-flow.md)
- [SELLER_MANAGEMENT_APIS_COMPLETE.md](./SELLER_MANAGEMENT_APIS_COMPLETE.md)
- [SELLER_RESET_API_DOCUMENTATION.md](./SELLER_RESET_API_DOCUMENTATION.md)
- [BUSINESS_DETAILS_API_DOCUMENTATION.md](./BUSINESS_DETAILS_API_DOCUMENTATION.md)
- [BUSINESS_DETAILS_IMPLEMENTATION_COMPLETE.md](./BUSINESS_DETAILS_IMPLEMENTATION_COMPLETE.md)
- [BUSINESS_DETAILS_VALIDATION_UPDATE.md](./BUSINESS_DETAILS_VALIDATION_UPDATE.md)
- [BANK_DETAILS_IMPLEMENTATION_COMPLETE.md](./BANK_DETAILS_IMPLEMENTATION_COMPLETE.md)
- [ADDRESS_DETAILS_IMPLEMENTATION_COMPLETE.md](./ADDRESS_DETAILS_IMPLEMENTATION_COMPLETE.md)

### Products & media

- [PRODUCT_API_DOCUMENTATION.md](./PRODUCT_API_DOCUMENTATION.md)
- [PRODUCT_IMPLEMENTATION_SUMMARY.md](./PRODUCT_IMPLEMENTATION_SUMMARY.md)
- [VARIABLE_PRODUCT_API_DOCUMENTATION.md](./VARIABLE_PRODUCT_API_DOCUMENTATION.md)
- [SELLER_PRODUCT_MANAGEMENT_API_DOCUMENTATION.md](./SELLER_PRODUCT_MANAGEMENT_API_DOCUMENTATION.md)
- [PRODUCT_DRAFT_VS_PUBLISH.md](./PRODUCT_DRAFT_VS_PUBLISH.md)
- [PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md](./PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md)
- [ADMIN_PRODUCT_REVIEW_API_DOCUMENTATION.md](./ADMIN_PRODUCT_REVIEW_API_DOCUMENTATION.md)
- [MEDIA_CENTER_API_DOCUMENTATION.md](./MEDIA_CENTER_API_DOCUMENTATION.md)
- [MEDIA_CENTER_FOLDER_BEHAVIOR.md](./MEDIA_CENTER_FOLDER_BEHAVIOR.md)
- [MEDIA_CENTER_IMPLEMENTATION_COMPLETE.md](./MEDIA_CENTER_IMPLEMENTATION_COMPLETE.md)

### Marketplace, cart, wishlist, offers

- [MARKETPLACE_API_DOCUMENTATION.md](./MARKETPLACE_API_DOCUMENTATION.md)
- [MARKETPLACE_HOME_API_DOCUMENTATION.md](./MARKETPLACE_HOME_API_DOCUMENTATION.md)
- [MARKETPLACE_SEARCH_API_DOCUMENTATION.md](./MARKETPLACE_SEARCH_API_DOCUMENTATION.md)
- [CART_API_DOCUMENTATION.md](./CART_API_DOCUMENTATION.md)
- [QA_CART_VALIDATION_TESTING.md](./QA_CART_VALIDATION_TESTING.md)
- [WISHLIST_API_DOCUMENTATION.md](./WISHLIST_API_DOCUMENTATION.md)
- [offer.md](./offer.md)
- [OFFER_CLEANUP_DOCUMENTATION.md](./OFFER_CLEANUP_DOCUMENTATION.md)

### Orders, logistics, payouts

- [ORDER_BUYER_API_DOCUMENTATION.md](./ORDER_BUYER_API_DOCUMENTATION.md)
- [ORDER_SELLER_API_DOCUMENTATION.md](./ORDER_SELLER_API_DOCUMENTATION.md)
- [ORDER_FLOW_DOCUMENTATION.md](./ORDER_FLOW_DOCUMENTATION.md)
- [BREAKING_CHANGES_ORDER_RENAME.md](./BREAKING_CHANGES_ORDER_RENAME.md)
- [KOOMBIYO_INTEGRATION.md](./KOOMBIYO_INTEGRATION.md)
- [CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md](./CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md)
- [PAYMENT_DETAILS_API_DOCUMENTATION.md](./PAYMENT_DETAILS_API_DOCUMENTATION.md)

### Admin, ops, env, database

- [ADMIN_API_DOCUMENTATION.md](./ADMIN_API_DOCUMENTATION.md)
- [INTERNAL_API_DOCUMENTATION.md](./INTERNAL_API_DOCUMENTATION.md)
- [CRON_JOBS_DOCUMENTATION.md](./CRON_JOBS_DOCUMENTATION.md)
- [REALTIME_SSE_GUIDE.md](./REALTIME_SSE_GUIDE.md)
- [SELLER_HUB_HOME_API.md](./SELLER_HUB_HOME_API.md)
- [ENVIRONMENT_VARIABLES_GUIDE.md](./ENVIRONMENT_VARIABLES_GUIDE.md)
- [ENV_FILE_MAINTENANCE.md](./ENV_FILE_MAINTENANCE.md)
- [PORTAL_DATABASE_DOCUMENTATION.MD](./PORTAL_DATABASE_DOCUMENTATION.MD)
- [IMPLEMENTATION_COMPLETE.md](./IMPLEMENTATION_COMPLETE.md)
- [notion1.md](./notion1.md), [notion2.md](./notion2.md), [notion3.md](./notion3.md) — schema/API dumps (historical)

Env examples at repo root: `.env.admin.example`, `.env.monitoring.example`, `.env.s3.example`.
