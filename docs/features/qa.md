# Product Q&A & Seller Ratings, Reviews & Questions

## Purpose

Buyer-facing marketplace Product Q&A (widget list + ask) and the Seller Hub "Ratings, Reviews & Questions" dashboard, Q&A management panel, store review list, and product review list.

## Location

`src/qa/`

- Parent: `qa.module.ts`
- Buyer: `buyer/controllers/product-qa.controller.ts`, `buyer/services/product-qa.service.ts`, `buyer/dto/`
- Seller: `seller/controllers/seller-qa.controller.ts`, `seller/services/seller-qa.service.ts`, `seller/services/seller-qa-stats.service.ts`, `seller/dto/`
- Shared: `shared/qa-display.ts`, `shared/qa.types.ts`, `shared/qa-pagination.dto.ts`

## Audience + Auth

- Buyer routes: Optional / Required Buyer JWT (`OptionalJwtAuthGuard`, `JwtAuthGuard`)
- Seller routes: Seller JWT (`SellerJwtAuthGuard`)

## Module / Route Prefixes

| Area | Route | Method | Auth | Description |
|------|-------|--------|------|-------------|
| Buyer Q&A | `/marketplace/products/:productId/questions` | `GET` | Optional JWT | List Q&A items + total widget count |
| Buyer Q&A | `/marketplace/products/:productId/questions` | `POST` | Buyer JWT | Ask a question about an approved product |
| Seller Hub | `/partners/ecommerce/qa/dashboard` | `GET` | Seller JWT | Ratings, Reviews & Questions dashboard KPIs |
| Seller Hub | `/partners/ecommerce/qa/questions` | `GET` | Seller JWT | List buyer questions with optional filters |
| Seller Hub | `/partners/ecommerce/qa/questions/pending` | `GET` | Seller JWT | List pending unanswered questions |
| Seller Hub | `/partners/ecommerce/qa/questions/:questionId/answer` | `POST` | Seller JWT | Answer a buyer question |
| Seller Hub | `/partners/ecommerce/qa/seller-ratings` | `GET` | Seller JWT | Store ratings & reviews list |
| Seller Hub | `/partners/ecommerce/qa/product-ratings` | `GET` | Seller JWT | Product ratings & reviews list |

## Dependencies

Prisma (`PrismaService`), Buyer Auth (`AuthModule`), Seller Auth (`EcommerceAuthModule`).

## Related Docs

- [QA_FEATURE_DOCUMENTATION.md](../QA_FEATURE_DOCUMENTATION.md)
- [PORTAL.openapi.json](../../PORTAL.openapi.json)
- [latest-api-change.md](../../latest-api-change.md)
