# Admin Product Review API Documentation

Base URL: `http://localhost:3000`
Auth: All endpoints require `Authorization: Bearer <admin_jwt>` header.
Roles: SUPER_ADMIN > ADMIN > MODERATOR > VIEWER (where noted)

---

## Table of Contents
1. [List Products (Review Queue)](#1-list-products)
2. [Get Status Counts](#2-get-status-counts)
3. [Get Product Detail](#3-get-product-detail)
4. [Get Product History](#4-get-product-history)
5. [Claim Product](#5-claim-product)
6. [Release Product](#6-release-product)
7. [Submit Review](#7-submit-review)
8. [Reject for Violation](#8-reject-for-violation)
9. [Get Product Rejection Reasons](#9-get-product-rejection-reasons)
10. [Field Decision Reference](#field-decision-reference)
11. [Product Status Flow](#product-status-flow)

---

## 1. List Products

**`GET /admin/products`**
Roles: VIEWER+

### Query Parameters

| Param | Type | Description |
|---|---|---|
| `status` | `ProductStatus` | Filter: `PENDING`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `VIOLATION`, `OUT_OF_STOCK`, `INACTIVE` |
| `productType` | `ProductType` | Filter: `SINGLE`, `VARIABLE`, `WHOLESALE_SINGLE`, `WHOLESALE_VARIABLE` |
| `search` | string | Search by product title or product ID |
| `sellerId` | string | Filter by seller internal ID |
| `myClaims` | boolean | Only show products claimed by the requesting admin |
| `resubmitted` | boolean | Only show resubmitted products (PENDING + prior rejection) |
| `startDate` | ISO date | Filter by `submittedAt` from date |
| `endDate` | ISO date | Filter by `submittedAt` to date |
| `page` | number | Page number (default: 1) |
| `limit` | number | Items per page (default: 10, max: 100) |

### Example Requests

```
GET /admin/products?status=PENDING&page=1&limit=10
GET /admin/products?resubmitted=true
GET /admin/products?myClaims=true
GET /admin/products?status=UNDER_REVIEW&productType=VARIABLE
GET /admin/products?search=Samsung&startDate=2024-12-01
```

### Response

```json
{
  "data": [
    {
      "id": "clx123...",
      "productId": "PR1000000001",
      "productType": "SINGLE",
      "title": "Samsung Galaxy S25 Ultra Dual SIM Titanium Grey",
      "thumbnail": "https://cdn.example.com/products/thumbnail.jpg",
      "status": "PENDING",
      "isResubmission": false,
      "claimedBy": null,
      "claimedAt": null,
      "seller": {
        "id": "seller123",
        "partnerId": "SELLER-LK-00001",
        "email": "seller@example.com",
        "mobile": "771234567",
        "storeName": "Samsung Official Store"
      },
      "submittedAt": "2024-12-12T08:34:00.000Z",
      "approvedAt": null,
      "createdAt": "2024-12-08T10:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 180,
    "page": 1,
    "limit": 10,
    "totalPages": 18
  }
}
```

---

## 2. Get Status Counts

**`GET /admin/products/counts`**
Roles: VIEWER+

Used to populate the tab badge counts on the product review queue page.

### Response

```json
{
  "pending": 15,
  "underReview": 8,
  "rejected": 3,
  "resubmitted": 2,
  "approved": 221,
  "violations": 1
}
```

---

## 3. Get Product Detail

**`GET /admin/products/:productId`**
Roles: VIEWER+
`:productId` — either the public ID (`PR1000000001`) or the internal cuid.

**Auto-claim behaviour:** If the product status is `PENDING` and the requester has MODERATOR+ role, the product is automatically claimed (status → `UNDER_REVIEW`).

### Response Structure

```json
{
  "id": "clx123...",
  "productId": "PR1000000001",
  "productType": "SINGLE",
  "status": "UNDER_REVIEW",
  "availability": true,
  "isResubmission": false,

  "claimedBy": "admin_cuid",
  "claimedAt": "2024-12-12T09:00:00.000Z",

  "fieldDecisions": null,
  "reviewedBy": null,
  "reviewedAt": null,
  "reviewNotes": null,
  "rejectionReasons": [],
  "rejectionCustomReason": null,

  "seller": {
    "id": "seller123",
    "partnerId": "SELLER-LK-00001",
    "email": "seller@example.com",
    "mobile": "771234567",
    "storeName": "Samsung Official Store"
  },

  "submittedAt": "2024-12-12T08:34:00.000Z",
  "approvedAt": null,
  "rejectedAt": null,
  "lastEditedAt": null,

  "title": "Samsung Galaxy S25 Ultra Dual SIM Titanium Grey 12GB RAM 512GB",
  "condition": "NEW",
  "brand": { "id": "brand123", "name": "Samsung", "slug": "samsung" },
  "isBrandPending": false,
  "pendingBrandName": null,
  "category": {
    "level1": { "id": "cat1", "name": "Electronic Devices" },
    "level2": { "id": "cat2", "name": "Laptops & Desktops" },
    "level3": { "id": "cat3", "name": "Laptops & Notebooks" }
  },

  "images": [
    { "id": "img1", "sortOrder": 0, "isPrimary": true, "url": "https://cdn.../image1.jpg", "thumbnailUrl": "https://cdn.../thumb1.jpg" }
  ],
  "video": { "type": "YOUTUBE", "url": "https://www.youtube.com/watch?v=abc", "file": null },
  "hasSizeGuide": false,
  "sizeGuide": null,

  "highlights": [
    "Samsung's top tier phone — Galaxy S25 Ultra in Titanium Whitesilver",
    "12GB RAM, 512GB Storage"
  ],
  "specifications": {
    "Brand": "Samsung",
    "Storage": "512GB",
    "RAM": "12GB"
  },
  "overview": "Get Samsung's top-tier phone...",
  "whatInBox": [
    { "name": "Mobile Phone", "quantity": 1 },
    { "name": "25W Fast Charger", "quantity": 1 }
  ],
  "freeItems": null,

  "warrantyType": "SELLER_WARRANTY",
  "warrantyPeriod": 2,
  "warrantyUnit": "YEARS",
  "warrantyPolicy": "Covers manufacturing defects...",

  "isImported": true,
  "importCountry": { "id": "uae", "name": "United Arab Emirates" },
  "estimatedShippingDays": 14,

  "metaTitle": null,
  "metaDescription": null,
  "searchKeywords": [],

  "singleProduct": {
    "price": "3000.00",
    "hasOfferPrice": true,
    "offerPrice": "2500.00",
    "offerValidFrom": "2025-08-25T00:00:00.000Z",
    "offerValidTo": "2025-09-25T00:00:00.000Z",
    "stock": 250,
    "lowStockThreshold": 5,
    "hasPurchaseLimit": true,
    "purchaseLimit": 50,
    "hasSellerSku": true,
    "sellerSku": "SAMSUNG-GALAXY-S25-128GB",
    "packageWeight": "10.000",
    "packageLength": "10.00",
    "packageWidth": "10.00",
    "packageHeight": "10.00"
  },
  "variableProduct": null,
  "wholesaleSingleProduct": null,
  "wholesaleVariableProduct": null
}
```

### Variable Product — `variableProduct` field

```json
"variableProduct": {
  "id": "vp123",
  "changeTitleWithVariant": false,
  "variantLevels": [
    {
      "id": "level1",
      "name": "Size",
      "sortOrder": 0,
      "options": [
        { "id": "opt1", "name": "Small", "sortOrder": 0, "images": [], "hasImages": false, "video": null },
        { "id": "opt2", "name": "Medium", "sortOrder": 1, "images": [], "hasImages": false, "video": null }
      ]
    },
    {
      "id": "level2",
      "name": "Color",
      "sortOrder": 1,
      "options": [
        {
          "id": "opt3", "name": "Black", "sortOrder": 0,
          "images": [
            { "sortOrder": 0, "url": "https://cdn.../black1.jpg", "thumbnailUrl": "https://cdn.../black1_thumb.jpg" }
          ],
          "hasImages": true,
          "video": null
        }
      ]
    }
  ],
  "variants": [
    {
      "id": "var1",
      "options": { "level1": "Small", "level2": "Black", "level3": null },
      "customTitle": null,
      "price": "2500.00",
      "hasOfferPrice": false,
      "offerPrice": null,
      "stock": 50,
      "hasSellerSku": true,
      "sellerSku": "SKU-S-BLACK",
      "packageWeight": "0.500",
      "packageLength": "20.00",
      "packageWidth": "15.00",
      "packageHeight": "5.00",
      "highlightsOverride": [],
      "specificationsOverride": null,
      "overviewOverride": null,
      "whatInBoxOverride": null,
      "freeItemsOverride": null,
      "status": "ACTIVE"
    }
  ]
}
```

### `rejectionReasonsMap` — Powers "View Reason"

Every product detail response includes `rejectionReasonsMap` — a flat map of all rejection reason IDs referenced anywhere in `fieldDecisions`, resolved to their full details:

```json
"rejectionReasonsMap": {
  "rr_id_1": {
    "id": "rr_id_1",
    "section": "IMAGE",
    "fieldName": "images",
    "code": "WATERMARK_OR_OVERLAY",
    "label": "Cover image has watermarks, text overlays, or logos"
  },
  "rr_id_2": {
    "id": "rr_id_2",
    "section": "VARIANTS",
    "fieldName": "variants",
    "code": "INCONSISTENT_OPTIONS",
    "label": "Variant options are inconsistent"
  }
}
```

The frontend uses this when rendering the "View Reason" link on rejected sections:
- `fieldDecisions.variantLevelDecisions["level_id"].rejectionReasonIds[0]`
  → look up in `rejectionReasonsMap` → get `.label` and `.code`

This applies equally to flat decisions, per-level, per-option-media, and per-combination decisions.
`rejectionReasonsMap` is `{}` when the product has no previous review decisions.

---

### New Brand Pending — `isBrandPending: true`

When a seller submitted a product with an unverified brand, the detail response shows:
```json
{
  "brand": null,
  "isBrandPending": true,
  "pendingBrandName": "Samsung",
  "brandName": "Samsung"
}
```
The frontend should display the "New Brand Requested" info badge and show the brand field as "Samsung (Not Approved)". When the admin approves the `brand` field decision, a new `Brand` record is created in the database automatically.

---

## 4. Get Product History

**`GET /admin/products/:productId/history`**
Roles: VIEWER+

### Response

```json
{
  "productId": "PR1000000001",
  "title": "Samsung Galaxy S25 Ultra...",
  "history": [
    {
      "id": "ver1",
      "versionId": "PRD-VER-LK-ABC123",
      "versionNumber": 1,
      "changeType": "CREATED",
      "changeDescription": "Product created as draft",
      "changedBy": "seller123",
      "changedByType": "SELLER",
      "adminNotes": null,
      "createdAt": "2025-07-08T10:15:00.000Z"
    },
    {
      "id": "ver2",
      "versionId": "PRD-VER-LK-DEF456",
      "versionNumber": 2,
      "changeType": "SUBMITTED",
      "changeDescription": "Product submitted for review",
      "changedBy": "seller123",
      "changedByType": "SELLER",
      "adminNotes": null,
      "createdAt": "2025-07-08T10:20:00.000Z"
    },
    {
      "id": "ver3",
      "versionId": "PRD-VER-LK-GHI789",
      "versionNumber": 3,
      "changeType": "REJECTED",
      "changeDescription": "Admin rejected product",
      "changedBy": "admin123",
      "changedByType": "ADMIN",
      "adminNotes": "Images are blurry, please re-upload",
      "createdAt": "2025-07-08T11:00:00.000Z"
    },
    {
      "id": "ver4",
      "versionNumber": 4,
      "changeType": "APPROVED",
      "changeDescription": "Admin approved product",
      "changedByType": "ADMIN",
      "createdAt": "2025-07-09T09:30:00.000Z"
    }
  ]
}
```

**`changeType` values:** `CREATED` · `SUBMITTED` · `APPROVED` · `REJECTED` · `EDITED` · `RESUBMITTED` · `ACTIVATED` · `INACTIVATED` · `DELETED` · `RESTORED` · `PRICE_CHANGED` · `STOCK_UPDATED`

---

## 5. Claim Product

**`POST /admin/products/:productId/claim`**
Roles: MODERATOR+
Sets product status → `UNDER_REVIEW` and locks it to the requesting admin.

**Rules:**
- Only `PENDING` or `UNDER_REVIEW` products can be claimed
- Blocked if claimed by another admin with an active (non-expired) claim
- Claims expire after 24 hours (auto-released on next list call)
- Max 10 active claims per admin

### Response

```json
{ "success": true, "message": "Product claimed for review" }
```

### Error Responses

| Status | Reason |
|---|---|
| 404 | Product not found |
| 400 | Product not in a claimable status |
| 400 | Max active claims reached |
| 409 | Already claimed by another admin |

---

## 6. Release Product

**`POST /admin/products/:productId/release`**
Roles: MODERATOR+
Returns product to `PENDING` status and clears the claim.

**Rules:** Admin can only release their own claim. SUPER_ADMIN can release any claim.

### Response

```json
{ "success": true, "message": "Product released back to review queue" }
```

---

## 7. Submit Review

**`POST /admin/products/:productId/review`**
Roles: MODERATOR+

Admin submits all decisions in one call (the "Submit" button at the end of the Price & Stock tab).

**Overall result is determined automatically:**
- Any decision anywhere `REJECTED` → product status = `REJECTED`
- All decisions `APPROVED` → product status = `APPROVED`

**Side effects on APPROVED:**
- `brand` APPROVED + `isBrandPending = true` → new `Brand` row created, product linked

**EDIT_AND_APPROVE** — supported on `title`, `brand`, `category`, and `variantCombinationDecisions[id].title`. Send `status: "EDIT_AND_APPROVE"` with `editedValue` to correct and approve in one action:

| Field | `editedValue` | Constraint | Effect |
|---|---|---|---|
| `title` | Corrected title text | Non-empty string | Overwrites `product.title` on the live record |
| `brand` | Brand ID **or** brand name (case-insensitive) | Only when `isBrandPending: true` | Looks up by ID → name → creates new if not found |
| `category` | Valid level-3 category ID | Must be active and level 3 | Replaces `categoryLevel3Id` on the live record |
| `variantCombinationDecisions[id].title` | Corrected variant title text | VARIABLE only; `changeTitleWithVariant` must be `true` | Overwrites `ProductVariant.customTitle` for that variant |

**`brand` — how `editedValue` is resolved:**
1. Passed value is tried as a **brand ID** → found → linked directly (admin selected from dropdown)
2. Not found by ID → tried as a **brand name** (case-insensitive, so `"samsung"` matches `"Samsung"`) → found → linked using its existing ID
3. Not found by name → **new brand created** with the provided name → linked

```json
// Product title — corrected text
{ "status": "EDIT_AND_APPROVE", "editedValue": "Samsung Galaxy S25 Ultra 5G Smartphone" }

// Brand — pass existing brand ID (from dropdown)
{ "status": "EDIT_AND_APPROVE", "editedValue": "cmk2idsj6007mw19kqldsndhx" }

// Brand — pass brand name (case-insensitive match or creates new)
{ "status": "EDIT_AND_APPROVE", "editedValue": "Samsung" }

// Category — pass level-3 category ID
{ "status": "EDIT_AND_APPROVE", "editedValue": "cmizwmo7t0004w1pkb4aj2dri" }

// Variant combination title — corrected variant title
"variantCombinationDecisions": {
    "cmmlsb8vc001hw1qge3d0dp1c": {
        "title": { "status": "EDIT_AND_APPROVE", "editedValue": "Samsung Galaxy S25 Ultra 5G, Black, Medium, Cotton" },
        "price": { "status": "APPROVED" },
        "package": { "status": "APPROVED" }
    },
    "cmmlsb8vf001jw1qgnnkmw3ab": {
        "title": { "status": "APPROVED" },
        "price": { "status": "APPROVED" },
        "package": { "status": "APPROVED" }
    }
}
```

---

### Request Body — SINGLE Product

```json
{
  "title":          { "status": "APPROVED" },
  "brand":          { "status": "APPROVED" },
  "condition":      { "status": "APPROVED" },
  "category":       { "status": "APPROVED" },
  "images":         { "status": "REJECTED", "rejectionReasonIds": ["rr_id_1"], "customReason": "Main image has watermark" },
  "video":          { "status": "APPROVED" },
  "highlights":     { "status": "APPROVED" },
  "specifications": { "status": "APPROVED" },
  "overview":       { "status": "APPROVED" },
  "whatInBox":      { "status": "APPROVED" },
  "freeItems":      { "status": "APPROVED" },
  "warranty":       { "status": "APPROVED" },
  "sizeGuide":      { "status": "APPROVED" },
  "price":          { "status": "APPROVED" },
  "package":        { "status": "APPROVED" },
  "adminNotes": "Cover image needs to be replaced"
}
```

---

### Request Body — VARIABLE Product

For variable products, `price` and `package` move **inside** `variantCombinationDecisions` (per SKU). Three additional maps are required:

```json
{
  "title":          { "status": "APPROVED" },
  "brand":          { "status": "APPROVED" },
  "condition":      { "status": "APPROVED" },
  "category":       { "status": "APPROVED" },
  "images":         { "status": "APPROVED" },
  "highlights":     { "status": "APPROVED" },
  "specifications": { "status": "APPROVED" },
  "overview":       { "status": "APPROVED" },
  "whatInBox":      { "status": "APPROVED" },
  "warranty":       { "status": "APPROVED" },

  "variantLevelDecisions": {
    "level_id_size":     { "status": "REJECTED", "rejectionReasonIds": ["rr_variants_1"], "customReason": "XXL option name is a typo" },
    "level_id_color":    { "status": "APPROVED" },
    "level_id_material": { "status": "APPROVED" }
  },

  "variantOptionMediaDecisions": {
    "opt_id_black": {
      "images": { "status": "APPROVED" },
      "video":  { "status": "APPROVED" }
    },
    "opt_id_blue": {
      "images": { "status": "REJECTED", "rejectionReasonIds": ["rr_image_1"] },
      "video":  { "status": "APPROVED" }
    }
  },

  "variantCombinationDecisions": {
    "var_id_1": {
      "title":    { "status": "APPROVED" },
      "highlights": { "status": "APPROVED" },
      "whatInBox":  { "status": "APPROVED" },
      "price":    { "status": "APPROVED" },
      "package":  { "status": "APPROVED" }
    },
    "var_id_3": {
      "title":    { "status": "REJECTED", "rejectionReasonIds": ["rr_title_1"], "editedValue": null },
      "highlights": { "status": "APPROVED" },
      "whatInBox":  { "status": "APPROVED" },
      "price":    { "status": "REJECTED", "rejectionReasonIds": ["rr_price_1"], "customReason": "Price for XL+Blue is 10x higher than other sizes" },
      "package":  { "status": "APPROVED" }
    }
  },

  "adminNotes": "Size level has typo. Blue images blurry. Variant 3 issues."
}
```

---

### Request Body — WHOLESALE_SINGLE Product

```json
{
  "title": { "status": "APPROVED" },
  "brand": { "status": "APPROVED" },
  "condition": { "status": "APPROVED" },
  "category": { "status": "APPROVED" },
  "images": { "status": "APPROVED" },
  "highlights": { "status": "APPROVED" },
  "specifications": { "status": "APPROVED" },
  "overview": { "status": "APPROVED" },
  "whatInBox": { "status": "APPROVED" },
  "warranty": { "status": "APPROVED" },
  "priceTier": { "status": "APPROVED" },
  "package":   { "status": "APPROVED" }
}
```

---

### Request Body — WHOLESALE_VARIABLE Product

Price tiers are **product-level** (flat `priceTier`). Combinations only need `package` decisions.

```json
{
  "title": { "status": "APPROVED" },
  "brand": { "status": "APPROVED" },
  "condition": { "status": "APPROVED" },
  "category": { "status": "APPROVED" },
  "images": { "status": "APPROVED" },
  "highlights": { "status": "APPROVED" },
  "specifications": { "status": "APPROVED" },
  "overview": { "status": "APPROVED" },
  "whatInBox": { "status": "APPROVED" },
  "warranty": { "status": "APPROVED" },
  "priceTier": { "status": "APPROVED" },

  "variantLevelDecisions": {
    "level_id_color": { "status": "APPROVED" },
    "level_id_size":  { "status": "APPROVED" }
  },

  "variantOptionMediaDecisions": {
    "opt_id_black": { "images": { "status": "APPROVED" }, "video": { "status": "APPROVED" } }
  },

  "variantCombinationDecisions": {
    "var_id_1": { "package": { "status": "APPROVED" } },
    "var_id_2": { "package": { "status": "REJECTED", "rejectionReasonIds": ["rr_package_1"] } }
  }
}
```

---

### Required Fields by Product Type

| Field | SINGLE | VARIABLE | WHOLESALE_SINGLE | WHOLESALE_VARIABLE |
|---|---|---|---|---|
| `title` | ✅ | ✅ | ✅ | ✅ |
| `brand` | ✅ | ✅ | ✅ | ✅ |
| `condition` | ✅ | ✅ | ✅ | ✅ |
| `category` | ✅ | ✅ | ✅ | ✅ |
| `images` | ✅ | ✅ | ✅ | ✅ |
| `video` | optional | optional | optional | optional |
| `highlights` | ✅ | ✅ | ✅ | ✅ |
| `specifications` | ✅ | ✅ | ✅ | ✅ |
| `overview` | ✅ | ✅ | ✅ | ✅ |
| `whatInBox` | ✅ | ✅ | ✅ | ✅ |
| `freeItems` | optional | optional | optional | optional |
| `warranty` | ✅ | ✅ | ✅ | ✅ |
| `sizeGuide` | optional | optional | optional | optional |
| `price` (flat) | ✅ | — | — | — |
| `priceTier` (flat) | — | — | ✅ | ✅ |
| `package` (flat) | ✅ | — | ✅ | — |
| `variantLevelDecisions` | — | ✅ | — | ✅ |
| `variantOptionMediaDecisions` | — | optional | — | optional |
| `variantCombinationDecisions` | — | ✅ | — | ✅ |

### Response

```json
{
  "success": true,
  "overallStatus": "REJECTED",
  "message": "Product rejected. Seller has been notified.",
  "productId": "PR1000000001"
}
```

### Error Responses

| Status | Reason |
|---|---|
| 404 | Product not found |
| 400 | Product is not `UNDER_REVIEW` |
| 400 | Missing required field decisions for product type |
| 403 | Product is claimed by another admin |

---

## 8. Reject for Violation

**`POST /admin/products/:productId/reject-violation`**
Roles: MODERATOR+

Immediately sets product status → `VIOLATION`. Can be triggered at any point during review (the "Reject For Violation" button is always visible in the UI).

Applicable from: `PENDING`, `UNDER_REVIEW`, `APPROVED`

### Request Body

```json
{
  "rejectionReasonIds": ["reason_id_violation_1", "reason_id_violation_2"],
  "customReason": "Product is counterfeit",
  "adminNotes": "Seller has been flagged"
}
```

### Response

```json
{
  "success": true,
  "message": "Product has been marked as a violation",
  "productId": "PR1000000001"
}
```

---

## 9. Get Product Rejection Reasons

**`GET /admin/products/config/rejection-reasons`**
Roles: VIEWER+

Returns all active product rejection reasons grouped by section → fieldName.

```
GET /admin/products/config/rejection-reasons
GET /admin/products/config/rejection-reasons?section=IMAGE
GET /admin/products/config/rejection-reasons?section=IMAGE&fieldName=images
```

### Response

```json
{
  "IMAGE": {
    "images": [
      { "id": "rr1", "code": "WATERMARK_OR_OVERLAY", "label": "Cover image has watermarks, text overlays, or logos" },
      { "id": "rr2", "code": "LOW_RESOLUTION", "label": "Images are low resolution or poorly cropped and do not show the item" },
      { "id": "rr3", "code": "UNRELATED_CONTENT", "label": "Images show unrelated products or misleading content" }
    ]
  },
  "VIOLATION": {
    "violation": [
      { "id": "rr10", "code": "ILLEGAL_ITEM", "label": "Item is illegal under Sri Lankan law or international rules" },
      { "id": "rr11", "code": "PROHIBITED_CATEGORY", "label": "Item belongs to a prohibited category such as weapons, drugs, or hazardous materials" }
    ]
  }
}
```

**Available sections:** `VIOLATION` · `TITLE` · `CATEGORY` · `BRAND` · `CONDITION` · `IMAGE` · `VIDEO` · `VARIANTS` · `HIGHLIGHTS` · `SPECIFICATIONS` · `OVERVIEW` · `WHATS_IN_THE_BOX` · `SIZE_GUIDE` · `PACKAGE` · `WARRANTY` · `PRICE` · `FREE_ITEMS` · `PRICE_TIER`

---

## Field Decision Reference

A `FieldDecision` object appears for every reviewable section:

```typescript
{
  status: "APPROVED" | "REJECTED" | "EDIT_AND_APPROVE"   // required
  rejectionReasonIds?: string[]                           // required when REJECTED
  customReason?: string                                   // optional free-text supplement
  editedValue?: string                                    // required when EDIT_AND_APPROVE (title, brand, category only)
}
```

### Section to Rejection Reason Section mapping

| Review Field | `ProductRejectionReasonSection` |
|---|---|
| `title` | `TITLE` |
| `brand` | `BRAND` |
| `condition` | `CONDITION` |
| `category` | `CATEGORY` |
| `images` | `IMAGE` |
| `video` | `VIDEO` |
| `variants` | `VARIANTS` |
| `highlights` | `HIGHLIGHTS` |
| `specifications` | `SPECIFICATIONS` |
| `overview` | `OVERVIEW` |
| `whatInBox` | `WHATS_IN_THE_BOX` |
| `freeItems` | `FREE_ITEMS` |
| `warranty` | `WARRANTY` |
| `sizeGuide` | `SIZE_GUIDE` |
| `price` | `PRICE` |
| `priceTier` | `PRICE_TIER` |
| `package` | `PACKAGE` |
| `reject-violation` body | `VIOLATION` |

---

## Product Status Flow

```
DRAFT
  │
  └─(seller publishes)──► PENDING
                              │
                 ┌────────────┴──────────────┐
                 ▼                           ▼
          UNDER_REVIEW             (stays PENDING if
                 │                  no admin claims)
       ┌─────────┴──────────┐
       ▼                    ▼
    APPROVED            REJECTED
       │                    │
 (visible to           (seller edits
  buyers)               + republishes)
       │                    │
  ┌────┴──────┐             └──► PENDING (isResubmission=true)
  ▼           ▼
OUT_OF_STOCK INACTIVE

VIOLATION  ← can be set from PENDING, UNDER_REVIEW, or APPROVED
DELETED    ← soft delete (any state)
```

### Status Descriptions

| Status | Description |
|---|---|
| `DRAFT` | Seller saved but not submitted |
| `PENDING` | Submitted by seller, waiting for admin |
| `UNDER_REVIEW` | Admin claimed and actively reviewing |
| `APPROVED` | Admin approved — visible to buyers |
| `REJECTED` | Admin rejected — seller must edit and resubmit |
| `OUT_OF_STOCK` | Stock depleted (auto-updated) |
| `INACTIVE` | Seller turned off availability |
| `VIOLATION` | Admin flagged for policy violation |
| `DELETED` | Soft-deleted |

---

## Error Codes

| HTTP | Code | Description |
|---|---|---|
| 400 | BAD_REQUEST | Missing required field decisions, invalid status transition |
| 401 | UNAUTHORIZED | Missing or invalid JWT token |
| 403 | FORBIDDEN | Insufficient role or product claimed by another admin |
| 404 | NOT_FOUND | Product not found |
| 409 | CONFLICT | Product already claimed by another admin |
