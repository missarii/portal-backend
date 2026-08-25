# Latest API Contract Change — `PORTAL.openapi.json` Sync & Review

**Date:** 2026-08-12
**Scope:** Audit `src/**` controller routes vs. `PORTAL.openapi.json`, add everything missing, fix stale/incorrect entries, and review the frontend-facing folder design.

---

## 1. How this was verified

I statically parsed every `*.controller.ts` under `src/` and extracted the **HTTP method + full route path** for each endpoint (controller base path + method decorator, converting `:param` → `{param}`), then compared that set against the routes recorded in `PORTAL.openapi.json`.

**Result — fully in sync:**

| Metric | Before | After |
|---|---|---|
| Routes in source | 435 | 435 |
| Routes in OpenAPI | 355 | **435** |
| Paths in OpenAPI | 343 | **408** |
| Missing from OpenAPI | 89 | **0** |
| Present in OpenAPI but not in source (stale) | 9 | **0** |
| JSON validity | – | ✅ valid |

Every endpoint implemented in the backend is now represented in `PORTAL.openapi.json`, and every recorded endpoint maps back to real source code.

---

## 2. New endpoints ADDED to `PORTAL.openapi.json`

> Format: `METHOD /path` → Folder

### Portal Business — **entire new module (was completely missing)**
- `GET /portal-business/registration` → Portal Business/Registration
- `POST /portal-business/registration/business_details`
- `POST /portal-business/registration/contact/send-otp`
- `POST /portal-business/registration/contact/verify-otp`
- `POST /portal-business/registration/contact`
- `POST /portal-business/registration/address`
- `GET /portal-business/categories` → Portal Business/Categories
- `POST /portal-business/me/media` → Portal Business/Media
- `DELETE /portal-business/internal/email/{email}` → Portal Business/Internal (internal/testing)

*Note:* the source controllers declare `@ApiTags` with an em-dash (`Portal Business — Registration`). I mapped to slash folders (`Portal Business/Registration`) to match the existing export convention.

### Authentication
- `GET /auth/profile` → Authentication/Users
- `GET /auth/sms-status` → Authentication/Users
- `GET /auth/google`, `GET /auth/google/callback` → Authentication/Users/Login
- `GET /auth/facebook`, `GET /auth/facebook/callback` → Authentication/Users/Login
- `POST /auth/social/apple` → Authentication/Users/Login

### User Account
- `GET /user-personal-info/summary` → User Account/User-Personal Info
- `PUT /user-personal-info/full-name` → User Account/User-Personal Info
- `GET /account/delete/status` → Account Deletion - Buyer
- `GET /partners/ecommerce/account/delete/status` → Account Deletion - Seller Hub

### Cart - Buyer
- `DELETE /cart/changes`
- `POST /cart/changes/acknowledge`
- `POST /cart/changes/availability/acknowledge`
- `POST /cart/changes/order/acknowledge`

### Home - Buyer
- `GET /marketplace/home/brands`
- `GET /marketplace/home/categories`
- `POST /marketplace/home/recently-viewed/sync`

### Locations
- `GET /locations/cities/postal-code`
- `GET /locations/hierarchy/{countryCode}`
- `GET /locations/statistics`

### Media Center (Seller)
- `GET /seller/media-center/files/stats`
- `POST /seller/media-center/files/upload`
- `PUT /seller/media-center/files/{fileId}`

### Products - Seller Hub
- `GET /partners/ecommerce/products/single` and `/single/{id}` (list/detail GET were missing; only POST/PUT existed)
- `GET /partners/ecommerce/products/variable` and `/variable/{id}`
- `GET /partners/ecommerce/products/wholesale-single` and `/wholesale-single/{id}`
- `GET /partners/ecommerce/products/wholesale-variable` and `/wholesale-variable/{id}`
- `POST /partners/ecommerce/products/variable/{id}/bulk-edit`
- `POST /partners/ecommerce/products/wholesale-variable/{id}/bulk-edit`
- `PATCH /partners/ecommerce/products/variable/variants/{variantId}`
- `PATCH /partners/ecommerce/products/wholesale-variable/variants/{variantId}`
- `POST /partners/ecommerce/products/{id}/resubmit` → Seller Product Management

### Seller Registration
- `PUT /partners/ecommerce/registration/store` (store UPDATE was missing; only GET existed)

### Account - Seller Hub
- `GET /partners/ecommerce/account/business-type`
- `GET /partners/ecommerce/account/company-info`
- `GET /partners/ecommerce/account/person-in-charge`
- `GET /partners/ecommerce/account/seller-info`
- `POST /partners/ecommerce/account/seller-info/whatsapp/change/cancel`
- `POST /partners/ecommerce/account/company-info/whatsapp/change/cancel`
- `POST /partners/ecommerce/account/company-info/whatsapp/change/new/verify-otp`

### Admin
- `GET /admin/auth/profile`, `POST /admin/auth/logout` → Admin
- `GET /admin/products/counts`
- `POST /admin/products/{productId}/claim`, `POST /admin/products/{productId}/release`
- `POST /admin/products/config/rejection-reasons`
- `PUT /admin/products/config/rejection-reasons/{id}`, `DELETE /admin/products/config/rejection-reasons/{id}`
- `POST /admin/sellers/config/rejection-reasons`
- `PUT /admin/sellers/config/rejection-reasons/{id}`, `DELETE /admin/sellers/config/rejection-reasons/{id}`
- `GET /admin/sellers/my-claims`
- `GET /admin/sellers/{sellerId}/status`
- `POST /admin/sellers/{sellerId}/claim`, `POST /admin/sellers/{sellerId}/release`, `POST /admin/sellers/{sellerId}/reassign`
- `POST /admin/seller-accounts/pending-changes/{changeId}/approve`, `POST /admin/seller-accounts/pending-changes/{changeId}/reject`
- `PATCH /admin/commission-rates/{categoryId}`, `GET /admin/commission-rates/{categoryId}/history`
- `POST /admin/master-data/brands`

### Control Panel
- `GET /control-panel/payouts/export` → Control Panel/Payout
- `PATCH /control-panel/auth/password` → Control Panel

### System / Infrastructure (explicitly included for completeness)
- `GET /` → System (root service info)
- `GET /health/ready` → System/Health
- `GET /health/sentry-test` → System/Health
- `GET /metrics` → System/Metrics
- `POST /webhook/koombiyo` → Webhooks/Koombiyo

---

## 3. Corrections made to existing entries

1. **Removed `POST /`** — the source has only `GET /` (app health root); `POST /` did not exist.
2. **Removed `POST /auth/send-otp`** — no such route exists in the `auth` controller.
3. **Fixed internal simulate routes** — the OpenAPI mixed two vocabularies; the backend uses **`/internal/simulate/orders/{orderId}/...`**, but the export had **`/internal/simulate/shipments/{shipmentId}/...`** for 5 statuses. Renamed: in-transit, out-for-delivery, delivery-failed, ready-for-pickup, not-collected → `/orders/{orderId}/...` (shipped & delivered were already correct).
4. **Fixed cleanup path** — `DELETE /internal/cleanup/seller/{sellerId}/shipments` → `/internal/cleanup/seller/{sellerId}/orders` to match the source controller.
5. **Fixed media params** — renamed `/seller/media-center/files/{fileIdOrId}` → `/seller/media-center/files/{fileId}` (param name now matches the controller).
6. **Fixed a wrong method** — `POST /internal/cleanup/seller/{sellerId}/orders` was added by mistake during editing; the real method is **`DELETE`** (now correct).

---

## 4. Folder / tag design review (frontend-facing)

The folder scheme is **good overall** — it is actor/context-first, which is exactly what a frontend dev wants (`Buyer`, `Seller Hub`, `Admin`, `Control Panel`). A few consistency clean-ups are **recommended** (renaming existing folder names will also propagate through `x-apidog-folder` and `tags` if you decide to do it):

| Current | Recommendation | Reason |
|---|---|---|
| `Offers-Buyer` | `Offers - Buyer` | Everywhere else uses "` - `" separator (Home - Buyer, Cart - Buyer, Orders - Buyer, Wishlist - Buyer) |
| `WA related APIs` | `WhatsApp related APIs` | "WA" is cryptic; spell it out |
| `Via Mobile num` (3 in Account Settings) | `Via Mobile Number` | Case/spelling consistency with `Via Mobile Num` used elsewhere; standardize to one |
| `Whatsapp` vs `WhatsApp` | `WhatsApp` | Brand capitalization |
| `INTERNAL APIS` group | Keep, but move `Webhooks/Koombiyo` + `System` under it OR keep separate — just document it | Internal-only endpoints are clearly labeled |
| `Portal Business` | Add a parent tag `Portal Business` | Not required; the sub-folders already exist |

The top-level `tags` array is intact, and each new operation was stamped with `x-apidog-folder` / `x-apidog-status: developing` to match the existing export format.

---

## 5. What was NOT changed

- Existing endpoint definitions and their payloads were left untouched (only additions + the targeted corrections above).
- The `Portal Business — Internal` endpoint (`DELETE /portal-business/internal/email/{email}`) and the `System`/`Webhooks`/`INTERNAL APIS` endpoints are **backend/internal** and were added so the contract is complete — they are not intended for frontend consumption.

---

## 6. Next steps / notes

- If you regenerate from source later, this file (or one like it) should be updated with the version of `PORTAL.openapi.json` it describes.
- New operations were added with minimal schema (summary + path params + generic 200 response). If you need richer request/response schemas for the newly added endpoints, those can be filled in from the matching DTOs in `src/**/dto`.
- The file was reformatted by the script (paths sorted, `indent=1`). JSON structure and content are intact and validated.

---

## 7. 2026-08-14 — Bank name & branch name now support Edit & Approve (`review/bank-details`)

**Scope:** Logic-only change. **No API endpoint or request/response schema changed**, so nothing was altered in `PORTAL.openapi.json`.

### What changed
- Endpoint affected (logic):
  - `POST /admin/seller-accounts/{sellerId}/review/bank-details` → `SellerAccountChangesService.reviewBankDetailsUpdate()`
  - `POST /admin/sellers/{sellerId}/review/bank-details` (registration pattern) → `SellerManagementService.reviewBankDetails()`
- Previously `EDIT_AND_APPROVE` was only supported for `accountHolderName` and `accountNumber` (`EDITABLE_BANK_FIELDS`). `bankName` and `branchName` could only be `APPROVE`/`REJECT`.
- Now `bankName` and `branchName` are also editable fields (`EDITABLE_BANK_FIELDS` now includes them) in **both** review flows.

### New behavior
When an admin sends `EDIT_AND_APPROVE` for `bankName` / `branchName` (with an `editedValue`), the backend:
1. Finds an existing `Bank` / `Branch` whose name matches the edited value (case-insensitive) and reuses it, **or** creates a new master-data record with a generated unique `bankCode` / `branchCode` when none matches.
2. Overrides the seller's pending selection by connecting the `BankDetails` relation to the resolved bank/branch, and clears `pendingBankId` / `pendingBranchId`.
3. If both `bankName` and `branchName` are edited, the edited branch is attached to the edited bank; if only the branch is edited, it is attached to the pending (or current) bank.

All changes remain inside the existing atomic transaction and respect the group `REJECT` logic (nothing applies when any field is rejected).

### Files changed
- `src/admin/seller-account-changes/services/seller-account-changes.service.ts`
  - Added `Prisma` import (for `Prisma.TransactionClient`).
  - Added `editedBankName` / `editedBranchName` state and updated `EDITABLE_BANK_FIELDS`.
  - Routed `EDIT_AND_APPROVE` for `bankName`/`branchName` to the new state.
  - Added find-or-create resolution inside the transaction.
  - Added helpers: `resolveBankIdByName`, `resolveBranchIdByName`, `generateUniqueBankCode`, `generateUniqueBranchCode`.
- `src/admin/seller-management/services/seller-management.service.ts` (registration-pattern flow — fixes the same `EDIT_AND_APPROVE is not supported for field: bankName` error)
  - Added `Prisma` import (for `Prisma.TransactionClient`).
  - Added `editedBankName` / `editedBranchName` state and added `bankName`/`branchName` to `EDITABLE_BANK_FIELDS`.
  - Routed `EDIT_AND_APPROVE` for `bankName`/`branchName` to the new state.
  - Added find-or-create resolution inside the transaction (connects `BankDetails.bank`/`bankDetails.branch`).
  - Added helpers: `resolveBankIdByName`, `resolveBranchIdByName`, `generateUniqueBankCode`, `generateUniqueBranchCode`.

### Request example
`POST /admin/seller-accounts/{sellerId}/review/bank-details`
```json
{
  "fieldDecisions": [
    { "fieldName": "bankName", "status": "EDIT_AND_APPROVE", "editedValue": "Bank of Ceylon" },
    { "fieldName": "branchName", "status": "EDIT_AND_APPROVE", "editedValue": "Colombo Fort" }
  ],
  "notes": "Corrected by admin"
}
```

---

## 8. 2026-08-15 — Seller order email notifications (seller-side)

**Scope:** New seller-facing email notifications for all order lifecycle events. **No API endpoint or request/response schema changed**, so nothing was altered in `PORTAL.openapi.json`.

### What changed

Added 11 new seller email notification methods to `SellerOrderEmailsService` and wired them into existing trigger points alongside the existing buyer email calls.

### New seller email scenarios & trigger points

| # | Email Scenario | Method | Trigger Location |
|---|---------------|--------|-----------------|
| 2 | You've Accepted The Order | `sendOrderAcceptedToSellerEmail` | `seller-orders.service.ts` → `confirm()` |
| 3 | Your Order Has Expired (not accepted) | `sendOrderExpiredToSellerEmail` | `order-expiry.cron.ts` → `expireOverdueOrders()` |
| 4 | Your Order Has Expired (not shipped) | `sendOrderExpiredForProcessingToSellerEmail` | `order-expiry.cron.ts` → `expireOverdueOrders()` |
| 5 | The Buyer Has Cancelled The Order | `sendOrderCancelledToSellerEmail` | `orders.service.ts` → `cancelItem()` |
| 6 | Some Items In The Order Have Been Cancelled | `sendOrderPartiallyCancelledToSellerEmail` | `orders.service.ts` → `cancelItem()` |
| 7 | You've Rejected The Order | `sendOrderRejectedToSellerEmail` | `seller-orders.service.ts` → `confirm()` & `rejectItem()` |
| 8 | You've Rejected Some Items In The Order | `sendOrderPartiallyRejectedToSellerEmail` | `seller-orders.service.ts` → `rejectItem()` |
| 9 | Some Items Accepted, Others Cancelled/Rejected | `sendOrderPartiallyAcceptedWithCancellationsToSellerEmail` | `seller-orders.service.ts` → `confirm()` |
| 10 | Your Order Has Been Delivered | `sendOrderDeliveredToSellerEmail` | `koombiyo-webhook.service.ts` → `handle()` |
| 11 | Delivery Of Your Order Has Failed | `sendOrderDeliveryFailedToSellerEmail` | `koombiyo-webhook.service.ts` → `handle()` |
| 12 | Some Items Accepted, Others Rejected | `sendOrderPartiallyAcceptedToSellerEmail` | `seller-orders.service.ts` → `confirm()` |

### Email design pattern

Each seller email follows the same design as `sendNewOrderEmail`:
- Uses the same **Zeptomail SMTP** transport
- Fetches seller email + store name from `prisma.sellerAccount` via the order
- Shared HTML wrapper with Portal branding, header, footer, social links, app download links
- Dev-mode logging when SMTP credentials are absent
- Error-safe: logs on failure, never throws

### Architecture

- `SellerOrderEmailsService` gained a private `sendToSeller()` helper + `buildBaseHtml()` shared template builder
- Each public method is small (~5-10 lines) — just constructs body content and delegates to `sendToSeller()`
- Existing `sendNewOrderEmail` and its `buildNewOrderEmailTemplate` remain untouched
- The 11 new methods are appended after the existing code

### Files changed

| File | Change |
|------|--------|
| `src/seller-orders/services/seller-order-emails.service.ts` | Added `getSellerFromOrder()`, `sendToSeller()`, `buildBaseHtml()` helpers + 11 public notification methods |
| `src/seller-orders/services/seller-orders.service.ts` | Injected `SellerOrderEmailsService`; added seller email calls in `confirm()` & `rejectItem()` |
| `src/orders/services/orders.service.ts` | Injected `SellerOrderEmailsService`; added seller email calls in `cancelItem()` |
| `src/orders/cron/order-expiry.cron.ts` | Injected `SellerOrderEmailsService`; added seller email calls in `expireOverdueOrders()` |
| `src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts` | Injected `SellerOrderEmailsService`; added seller email calls in `handle()` |
| `src/logistics/koombiyo/koombiyo.module.ts` | Added `SellerEmailModule` to imports |

I confirm that **no API endpoint or schema was changed**, so `PORTAL.openapi.json` requires no update.

---

## 9. 2026-08-16 — Address details EDIT_AND_APPROVE for address line 1 / line 2

**Scope:** Update to the existing `POST /admin/sellers/{sellerId}/review/address-details` (initial registration flow). No new endpoint or route added/removed — the request body example/schema in `PORTAL.openapi.json` was updated to document the new optional `fieldDecisions` payload (backward compatible).

### What changed

Previously `reviewAddressDetails` could only **approve or reject the entire address section** (`action: 'APPROVE' | 'REJECT'`). It now also supports **field-level decisions** via `fieldDecisions`, enabling the admin frontend's "edit & approve" button for **address line 1** and **address line 2** on all three address types (business, warehouse, return).

### New request payload

`POST /admin/sellers/{sellerId}/review/address-details`
```json
{
  "fieldDecisions": [
    { "fieldName": "businessAddressLine1", "status": "EDIT_AND_APPROVE", "editedValue": "123 Galle Road" },
    { "fieldName": "businessAddressLine2", "status": "APPROVED" },
    { "fieldName": "warehouseAddressLine1", "status": "EDIT_AND_APPROVE", "editedValue": "Warehouse Zone B" },
    { "fieldName": "returnAddressLine1", "status": "APPROVED" }
  ],
  "notes": "Corrected address lines"
}
```

### Supported field names (EDIT_AND_APPROVE)

- `businessAddressLine1`, `businessAddressLine2`
- `warehouseAddressLine1`, `warehouseAddressLine2`
- `returnAddressLine1`, `returnAddressLine2`

### Logic

- The endpoint accepts the **same generic `fieldDecisions` format** used by the business-details / bank-details review endpoints:
  ```json
  { "fieldDecisions": [ { "fieldName": "...", "status": "APPROVED", "reasonIds": [...], "customReason": "...", "editedValue": "..." } ] }
  ```
- `APPROVED` / `REJECTED` are accepted for **any** field name (the section outcome is derived from the whole decision set) with `reasonIds` / `rejectReasons` resolved to rejection-reason labels.
- `EDIT_AND_APPROVE` → requires `editedValue`, and is only applied for plain-text address columns: `business/warehouse/return` **AddressLine1**, **AddressLine2**, **ContactName**, **ContactNumber**. The corrected value is written directly to the live address column and counts as approved.
- `REJECTED` → collects an `adminCommands` `REJECT_<FIELD>` entry; the whole section becomes `REJECTED` (consistent with the removed `PARTIALLY_REJECTED` state).
- If all decisions resolve to approved → section `APPROVED`; otherwise → `REJECTED`.
- The legacy `action` (whole-section approve/reject) path remains fully supported for backward compatibility.

### Files changed

| File | Change |
|------|--------|
| `src/admin/seller-management/dto/review-seller.dto.ts` | `ReviewAddressDetailsDto` now accepts optional `fieldDecisions` (`FieldReviewDecisionDto[]`) + `notes`; `action`/reject-reason fields made optional for backward compatibility |
| `src/admin/seller-management/services/seller-management.service.ts` | Added field-level branch in `reviewAddressDetails()` + new private `reviewAddressDetailsByField()` implementing `EDIT_AND_APPROVE` for the 6 address-line fields |

I confirm that **no new endpoint or route was added/removed**. `PORTAL.openapi.json` was updated: the request-body example for `/admin/sellers/{sellerId}/review/address-details` now documents the `fieldDecisions` payload (with `EDIT_AND_APPROVE` + `editedValue`, `REJECTED` + `reasonIds`/`customReason`, and `APPROVED`) alongside the legacy `action` path.


---

## 10. 2026-08-18 — Fix: Product image missing in the cart "Order Changes" / "Product Availability" lists

**Scope:** Bug fix only. No endpoint, route, request body, or response **shape** changed — no update to `PORTAL.openapi.json`.

### Bug
> 1. Add a product to the cart.
> 2. Update the product details (e.g., image or product information) from the seller side.
> 3. Navigate to the **Order Changes** list.
>
> **Expected:** The affected product's image is displayed.
> **Actual:** The product image is missing (empty) in the Order Changes list.

### Root cause
Cart change logs (`CartValidationLog`) are generated by the cart-validation flow, and each entry's
`productImage` was read straight from the raw `MediaFile.s3Url`:

- `src/cart/processors/cart-validation.processor.ts` — `onPriceChanged`, `onMoqChanged`, `toRemovedItem`
- `src/cart/services/cart-validation.service.ts` — `resolveImage()` (used by `validateAndApply`, the `POST /orders` guard)

Media Center files (the default source for product images) are stored as **private** R2 objects, so
`MediaFile.s3Url` is persisted as an **empty string** and only `s3Key` is saved
(see `media-s3.service.ts`). The raw empty `s3Url` was therefore stored in the change-log entries, and the
frontend had no URL to render — the image disappeared from the Order Changes / Product Availability lists.

This is the same root cause previously fixed for the seller Product Preview in
`latest-bug-fix.md` (via `MediaCenterService.resolveMediaFileUrl()`), but that fix had **not** been applied
to cart-validation log generation.

### Fix
Resolve every cart-validation `productImage` through `MediaCenterService.resolveMediaFileUrl()`, which
returns the stored public URL for public files and a **pre-signed URL** for private files (so they render):

- `src/cart/cart.module.ts` — import `MediaCenterModule`.
- `src/cart/processors/cart-validation.processor.ts` — inject `MediaCenterService`; include
  `s3Key`/`isPublic` in the product `mediaFile` selects; make `toRemovedItem` and the per-cart summary
  builders async; add a private `resolveImageUrl()` helper and use it in `onPriceChanged`, `onMoqChanged`,
  and `toRemovedItem`.
- `src/cart/services/cart-validation.service.ts` — inject `MediaCenterService`; make `resolveImage()`
  async and resolve via `resolveMediaFileUrl()`; `validateAndApply()` awaits it.
- `src/orders/services/orders.service.ts` — add `s3Key`/`isPublic` to the `CART_PRODUCT_INCLUDE`
  `mediaFile` select so `validateAndApply()` (the `POST /orders` guard) can pre-sign private files.

### API / Contract impact
- **None.** Routes, methods, auth, and response shapes are unchanged.
- **Behavior fix only:** `productImage` in `GET /cart/changes` (Order Changes and Product Availability
  lists) now contains a real, renderable URL (public URL or pre-signed URL) instead of empty for private
  Media Center files.
- **No frontend changes required** — the frontend already reads the same `productImage` field.
- **No DB schema change; no migration required.**

### Files changed
| File | Change |
|------|--------|
| `src/cart/cart.module.ts` | Import `MediaCenterModule` |
| `src/cart/processors/cart-validation.processor.ts` | Resolve `productImage` via `resolveMediaFileUrl()` (pre-signed for private files) in all change-log builders |
| `src/cart/services/cart-validation.service.ts` | `resolveImage()` resolves private-file URLs via `MediaCenterService` |
| `src/orders/services/orders.service.ts` | `CART_PRODUCT_INCLUDE` mediaFile select now includes `s3Key`/`isPublic` |

> Note: the synchronous `GET /cart` list mapper (`CartService.resolvePrimaryImage` /
> `mapCartItem`) has the same latent private-file behavior but is out of scope for this reported bug
> (Order Changes list) and would require a larger refactor; it can be addressed separately if the cart
> list images also fail to render for Media Center files.

---

## 11. 2026-08-20 — Product Q&A & Seller Ratings, Reviews & Questions Hub

**Scope:** New feature module located in `src/qa/` backed by NestJS `QaModule`. 8 new endpoints added and synced in `PORTAL.openapi.json`.

### Features & Endpoints Summary

#### Buyer-facing Product Page Q&A Widget (`ProductQaController`)
- `GET /marketplace/products/{productId}/questions` → Returns product summary header, total Q&A count (e.g. `Questions & Answers (213)`), and paginated questions list with masked buyer display names (`J*** Doe`), timestamps, answer body, responder badge (`Portal` / `Seller`), and response time label (`Within 5 minutes`, `Within 3 hours`, `After 2 days`).
- `POST /marketplace/products/{productId}/questions` → Allows authenticated buyer to ask a question (`AskProductQuestionDto`). Creates a question in `PENDING` status.

#### Seller Hub Ratings, Reviews & Questions (`SellerQaController`)
- `GET /partners/ecommerce/qa/dashboard` → Returns hub KPIs (Average Seller Rating, Average Product Rating, Response Rate %, Average Response Time label, Pending Questions count, Total Questions/Reviews) + star breakdown distributions + top rated products list + recent ratings & questions.
- `GET /partners/ecommerce/qa/questions` → List buyer questions for the seller's products with optional `productId` and `status` (`ALL` | `PENDING` | `ANSWERED`) filters.
- `GET /partners/ecommerce/qa/questions/pending` → List pending unanswered questions waiting for seller action.
- `POST /partners/ecommerce/qa/questions/{questionId}/answer` → Seller answers a buyer question (`AnswerProductQuestionDto`). Updates question status to `ANSWERED` and records answer.
- `GET /partners/ecommerce/qa/seller-ratings` → Returns store-level rating summary and paginated buyer store reviews.
- `GET /partners/ecommerce/qa/product-ratings` → Returns product-level rating summary and paginated product reviews (filterable by product).

### Backend Implementation Details
- `src/qa/qa.module.ts` imports `PrismaModule`, `AuthModule` (buyer auth), and `EcommerceAuthModule` (seller auth).
- Shared helper `src/qa/shared/qa-display.ts` computes response time labels (`responseTimeLabel`) and average response minutes (`averageResponseMinutes`).
- OpenAPI specification `PORTAL.openapi.json` fully updated with new paths and tags under `Product Q&A` and `Seller Hub/Ratings, Reviews & Questions`.

### Files Created / Modified
| File | Purpose |
|------|---------|
| `src/qa/qa.module.ts` | NestJS module registering controllers and services |
| `src/qa/buyer/controllers/product-qa.controller.ts` | Buyer Q&A widget endpoints |
| `src/qa/buyer/services/product-qa.service.ts` | Buyer Q&A listing and creation service logic |
| `src/qa/buyer/dto/*` | DTOs for buyer question requests & responses |
| `src/qa/seller/controllers/seller-qa.controller.ts` | Seller Hub Q&A and Ratings endpoints |
| `src/qa/seller/services/seller-qa.service.ts` | Seller question management and answering logic |
| `src/qa/seller/services/seller-qa-stats.service.ts` | Seller hub stats, KPI aggregation & ratings logic |
| `src/qa/seller/dto/*` | DTOs for seller dashboard, question lists, and review lists |
| `src/qa/shared/*` | Shared display helpers, types, and pagination DTO |
| `PORTAL.openapi.json` | Updated OpenAPI spec with 8 new endpoints |
| `latest-api-change.md` | API contract change log |
