# Product Listing API Documentation

## Overview

This document provides comprehensive documentation for the Product Listing system in the Portal multi-vendor e-commerce platform. It covers all implemented product types: **Single Product**, **Variable Product**, **Wholesale Single Product**, and **Wholesale Variable Product**.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Database Schema](#database-schema)
3. [Authentication](#authentication)
4. [Single Product API](#single-product-api)
5. [Variable Product API](#variable-product-api)
6. [Wholesale Single Product API](#wholesale-single-product-api)
7. [Wholesale Variable Product API](#wholesale-variable-product-api)
8. [Common Concepts](#common-concepts)
9. [Product Lifecycle](#product-lifecycle)
10. [Error Handling](#error-handling)
11. [Changelog](#changelog)

---

## Architecture Overview

### Design Pattern: Hybrid Approach (Class Table Inheritance)

The system uses a hybrid approach combining:
- **Unified `Product` table** — Contains fields common to all product types
- **Type-specific tables** — Contains only type-specific fields (`single_products`, `variable_products`, `wholesale_single_products`)

**Benefits:**
- No data duplication for common fields
- Type safety with dedicated tables
- Easy queries across all products
- Clean schema without NULL bloat
- Extensible for new product types

### Product Types

| Type | Table | Status |
|------|-------|--------|
| `SINGLE` | `single_products` | Implemented |
| `VARIABLE` | `variable_products` | Implemented |
| `WHOLESALE_SINGLE` | `wholesale_single_products` | Implemented |
| `WHOLESALE_VARIABLE` | `wholesale_variable_products` | Planned |

### Base URL

```
http://localhost:3000
```

> There is no `/api` global prefix. All endpoints are at the root.

---

## Database Schema

### Core Tables

#### 1. `products` (Unified Base Table)

Stores common fields for all product types.

```prisma
model Product {
  id          String      @id @default(cuid())
  productId   String?     @unique // PR0000000001 format (null for drafts)
  productType ProductType // SINGLE, VARIABLE, WHOLESALE_SINGLE, WHOLESALE_VARIABLE

  title      String
  titleLower String?
  slug       String?

  categoryLevel1Id String?
  categoryLevel2Id String?
  categoryLevel3Id String   // Required (leaf node)

  brandId          String?
  brandName        String?
  isBrandPending   Boolean @default(false)
  pendingBrandName String?

  condition  ConditionType
  highlights String[]
  specifications Json?
  overview   String
  whatInBox  Json?
  freeItems  Json?

  videoUrl    String?
  videoType   VideoType?
  videoFileId String?
  hasSizeGuide     Boolean @default(false)
  sizeGuideImageId String?

  isImported            Boolean @default(false)
  importCountryId       String?
  estimatedShippingDays Int?

  warrantyType   WarrantyType
  warrantyPeriod Int?
  warrantyUnit   WarrantyUnit?
  warrantyPolicy String?

  status       ProductStatus @default(DRAFT)
  availability Boolean       @default(true)

  reviewedBy            String?
  reviewedAt            DateTime?
  reviewNotes           String?
  rejectionReasons      String[]
  rejectionCustomReason String?

  metaTitle       String?
  metaDescription String?
  searchKeywords  String[]

  sellerId String
  storeId  String

  singleProduct            SingleProduct?
  variableProduct          VariableProduct?
  wholesaleSingleProduct   WholesaleSingleProduct?

  images   ProductImage[]
  versions ProductVersion[]

  createdAt    DateTime
  updatedAt    DateTime
  publishedAt  DateTime?
  submittedAt  DateTime?
  approvedAt   DateTime?
  rejectedAt   DateTime?
  lastEditedAt DateTime?
}
```

#### 2. `single_products`

```prisma
model SingleProduct {
  price          Decimal
  hasOfferPrice  Boolean   @default(false)
  offerPrice     Decimal?
  offerValidFrom DateTime?
  offerValidTo   DateTime?
  stock             Int
  lowStockThreshold Int     @default(5)
  hasPurchaseLimit  Boolean @default(false)
  purchaseLimit     Int?
  hasSellerSku  Boolean @default(false)
  sellerSku     String?
  packageWeight Decimal
  packageLength Decimal
  packageWidth  Decimal
  packageHeight Decimal
  volumetricWeight   Decimal?
  discountPercentage Int?
}
```

#### 3. `variable_products`

```prisma
model VariableProduct {
  changeTitleWithVariant Boolean @default(false)
  defaultPrice          Decimal?
  defaultOfferPrice     Decimal?
  defaultStock          Int
  defaultPackageWeight  Decimal?
  defaultPackageLength  Decimal?
  defaultPackageWidth   Decimal?
  defaultPackageHeight  Decimal?
  imageBearingLevelId   String?
  variantLevels VariantLevel[]
  variants      ProductVariant[]
}
```

#### 4. `wholesale_single_products`

```prisma
model WholesaleSingleProduct {
  discountType         WholesaleDiscountType
  priceTiers           Json    // Array of tier objects; structure varies by discountType
  minimumOrderQuantity Int     @default(1) // Auto-derived from first tier
  stock             Int
  lowStockThreshold Int     @default(5)
  hasSellerSku     Boolean @default(false)
  sellerSku        String?
  packageWeight    Decimal
  packageLength    Decimal
  packageWidth     Decimal
  packageHeight    Decimal
  volumetricWeight Decimal?
}
```

### Enums

```typescript
enum ProductStatus {
  DRAFT         // Seller saved as draft
  PENDING       // Submitted for review
  UNDER_REVIEW  // Admin reviewing
  APPROVED      // Published
  REJECTED      // Admin rejected
  OUT_OF_STOCK  // Auto-status: stock = 0 for retail; stock < MOQ for wholesale
  INACTIVE      // Seller disabled availability
  DELETED       // Soft delete
  VIOLATION     // Policy violation
}

enum ProductType {
  SINGLE
  VARIABLE
  WHOLESALE_SINGLE
  WHOLESALE_VARIABLE
}

enum ConditionType { NEW | USED | REFURBISHED }
enum VideoType     { YOUTUBE | UPLOAD }
enum WarrantyType  { NO_WARRANTY | SELLER_WARRANTY | MANUFACTURER_WARRANTY }
enum WarrantyUnit  { MONTHS | YEARS }

enum WholesaleDiscountType {
  FIXED_PRICE
  DISCOUNT_AMOUNT
  DISCOUNT_PERCENTAGE
  CARTON_FIXED_PRICE
  CARTON_DISCOUNT_AMOUNT
  CARTON_DISCOUNT_PERCENTAGE
}
```

---

## Authentication

All product endpoints require seller JWT authentication.

```
Authorization: Bearer <seller_jwt_token>
```

> Sellers must have **completed registration** (all 4 steps approved) before they can create products.

---

## Single Product API

Base path: `/partners/ecommerce/products/single`

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/partners/ecommerce/products/single?action=draft` | Save as draft |
| `POST` | `/partners/ecommerce/products/single?action=publish` | Submit for review |
| `PUT` | `/partners/ecommerce/products/single/:id?action=publish` | Update and submit for review (default) |
| `PUT` | `/partners/ecommerce/products/single/:id?action=draft` | Update and keep as draft (DRAFT products only) |
| `GET` | `/partners/ecommerce/products/single/:id` | Get product details |
| `GET` | `/partners/ecommerce/products/single` | List products with filters |

---

### POST /partners/ecommerce/products/single — Create Product

**Content-Type:** `multipart/form-data`

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `draft` | `draft` = relaxed validation; `publish` = strict + submits for review |

#### File Fields

| Field | Type | Limit | Notes |
|-------|------|-------|-------|
| `images[]` | image/* | 10 MB each, max 8 | Direct upload from device |
| `video` | video/mp4 | 100 MB | Required when `videoType=UPLOAD` and no `videoId` |
| `sizeGuideImage` | image/* | 10 MB | Required for publish when `hasSizeGuide=true` |

#### Form Fields

**Basic Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `title` | string | Required (min 5) | Required (min 10, max 200) | |
| `categoryLevel3Id` | CUID | Required | Required | Must be Level 3 active category |
| `brandId` | CUID | Optional | One of these required | Existing brand |
| `pendingBrandName` | string | Optional | One of these required | New brand (goes for approval) |
| `condition` | enum | Optional | Required | `NEW` \| `USED` \| `REFURBISHED` |

**Media:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `imageIds[]` | CUID[] | Optional | — | Existing media center images |
| `videoType` | enum | Optional | Optional | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | — | — | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Optional | Optional | Media center video (when `videoType=UPLOAD`) |
| `hasSizeGuide` | boolean | Optional | Optional | If `true`, `sizeGuideImage` required for publish |

> **Image Sources:** You can combine direct file uploads (`images[]`) and media center IDs (`imageIds[]`). Total must be 1–8 images.

**Product Details:**

| Field | Type | Draft | Publish |
|-------|------|-------|---------|
| `highlights[]` | string[] | Optional | Required (1–10, each 10–100 chars) |
| `specifications` | JSON string | Optional | Required (min 1) |
| `overview` | string | Optional | Required (min 1 char) |
| `whatInBox` | JSON string | Optional | Optional |
| `freeItems` | JSON string | Optional | Optional |

**Pricing & Stock:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `availability` | boolean | Optional | Optional | Default `true` |
| `price` | number | Optional | Required | Min 0.01, max 2 decimals |
| `hasOfferPrice` | boolean | Optional | Optional | Default `false` |
| `offerPrice` | number | — | — | Required when `hasOfferPrice=true` |
| `offerValidFrom` | ISO date | — | — | Required when `hasOfferPrice=true` |
| `offerValidTo` | ISO date | — | — | Required when `hasOfferPrice=true` |
| `stock` | integer | Optional | Required | Min 1 |
| `hasPurchaseLimit` | boolean | Optional | Optional | Default `false` |
| `purchaseLimit` | integer | — | — | Required when `hasPurchaseLimit=true` |

**Logistics:**

| Field | Type | Draft | Publish |
|-------|------|-------|---------|
| `hasSellerSku` | boolean | Optional | Optional |
| `sellerSku` | string | — | — | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | Optional | Required | kg, min 0.001, max 1000 |
| `packageLength` | number | Optional | Required | cm, min 0.01, max 200 |
| `packageWidth` | number | Optional | Required | cm |
| `packageHeight` | number | Optional | Required | cm |

**Import Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `isImported` | boolean | Optional | Optional | Default `false` |
| `importCountryId` | CUID | — | — | Required when `isImported=true` |
| `estimatedShippingDays` | integer | — | — | Required when `isImported=true`, 1–30 |

**Warranty:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `warrantyType` | enum | Optional | Required | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Optional | — | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | Optional | — | Required when type ≠ `NO_WARRANTY`. `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Optional | — | Required when type ≠ `NO_WARRANTY` |

#### JSON Field Formats

```json
// specifications
[{ "name": "Screen Size", "value": "6.7 inches" }, { "name": "RAM", "value": "12GB" }]

// whatInBox
[{ "name": "Smartphone", "quantity": 1 }, { "name": "USB-C Cable", "quantity": 1 }]

// freeItems
[{ "name": "Phone Case", "quantity": 1 }]
```

#### Examples

**Save as draft (minimal):**
```bash
curl -X POST "http://localhost:3000/partners/ecommerce/products/single?action=draft" \
  -H "Authorization: Bearer <token>" \
  -F "images[]=@product.jpg" \
  -F "title=Samsung Galaxy S25 Ultra 5G" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn"
```

**Publish for review (full):**
```bash
curl -X POST "http://localhost:3000/partners/ecommerce/products/single?action=publish" \
  -H "Authorization: Bearer <token>" \
  -F "imageIds[]=clx1abc123def456ghi789jkl" \
  -F "imageIds[]=clx2abc123def456ghi789jkl" \
  -F "title=Samsung Galaxy S25 Ultra 5G Dual SIM 256GB" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn" \
  -F "brandId=clx4brand123456789" \
  -F "condition=NEW" \
  -F "highlights[]=6.7-inch AMOLED display with 120Hz" \
  -F "highlights[]=Triple camera with 108MP sensor" \
  -F 'specifications=[{"name":"Screen Size","value":"6.7 inches"},{"name":"RAM","value":"12GB"}]' \
  -F "overview=Detailed product description here..." \
  -F "availability=true" \
  -F "price=125000" \
  -F "hasOfferPrice=true" \
  -F "offerPrice=119999" \
  -F "offerValidFrom=2025-06-01T00:00:00.000Z" \
  -F "offerValidTo=2025-12-31T23:59:59.999Z" \
  -F "stock=100" \
  -F "hasPurchaseLimit=true" \
  -F "purchaseLimit=5" \
  -F "hasSellerSku=true" \
  -F "sellerSku=SAM-S25U-256" \
  -F "packageWeight=0.250" \
  -F "packageLength=15.5" \
  -F "packageWidth=8.0" \
  -F "packageHeight=1.0" \
  -F "warrantyType=SELLER_WARRANTY" \
  -F "warrantyPeriod=12" \
  -F "warrantyUnit=MONTHS" \
  -F "warrantyPolicy=12-month seller warranty covers manufacturing defects."
```

#### Response — 201 Created

```json
{
  "success": true,
  "message": "Product saved as draft successfully",
  "data": {
    "id": "clxproduct123",
    "productId": null,
    "productType": "SINGLE",
    "title": "Samsung Galaxy S25 Ultra 5G",
    "slug": "samsung-galaxy-s25-ultra-5g",
    "status": "DRAFT",
    "availability": true,
    "categoryLevel3Id": "clx3def456ghi789jkl012mn",
    "categoryName": "Smartphones",
    "brandId": "clx4brand123456789",
    "brandName": "Samsung",
    "isBrandPending": false,
    "condition": "NEW",
    "images": [
      {
        "id": "clximg1",
        "mediaFileId": "clx1abc123def456ghi789jkl",
        "mediaFileUrl": "https://r2.cloudflarestorage.com/...",
        "sortOrder": 0,
        "isPrimary": true
      }
    ],
    "highlights": ["6.7-inch AMOLED display with 120Hz"],
    "specifications": [{ "name": "Screen Size", "value": "6.7 inches" }],
    "overview": "...",
    "price": 125000.00,
    "hasOfferPrice": false,
    "offerPrice": null,
    "discountPercentage": null,
    "stock": 100,
    "lowStockThreshold": 5,
    "hasPurchaseLimit": false,
    "purchaseLimit": null,
    "hasSellerSku": false,
    "sellerSku": null,
    "packageWeight": 0.25,
    "packageLength": 15.5,
    "packageWidth": 8.0,
    "packageHeight": 1.0,
    "volumetricWeight": 0.025,
    "isImported": false,
    "warrantyType": "SELLER_WARRANTY",
    "warrantyPeriod": 12,
    "warrantyUnit": "MONTHS",
    "sellerId": "clxseller123",
    "storeId": "PTS-LK-EC-12345678",
    "createdAt": "2025-02-23T10:00:00.000Z",
    "updatedAt": "2025-02-23T10:00:00.000Z",
    "submittedAt": null,
    "publishedAt": null
  }
}
```

---

### PUT /partners/ecommerce/products/single/:id — Update Product

**Content-Type:** `application/json`

All fields are optional. Only the fields you include will be updated.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `publish` | `draft` = save without submitting (only when product is currently `DRAFT`); `publish` = submit for review (default) |

**Status rules:**
- `UNDER_REVIEW` → cannot edit (returns 400)
- `PENDING` → cannot edit (returns 400)
- `DELETED` → cannot edit (returns 400)
- `DRAFT` + `?action=draft` → saves changes, stays `DRAFT` (relaxed validation — pricing rules not enforced)
- `DRAFT` + `?action=publish` → assigns a `productId`, moves to `PENDING`
- All other editable statuses + any action → moves to `PENDING` for re-review

**Updatable Fields:**

| Field | Type | Notes |
|-------|------|-------|
| `title` | string | Min 10, max 200 chars |
| `categoryLevel3Id` | CUID | Level 3 active category |
| `brandId` | CUID | Existing brand |
| `pendingBrandName` | string | New brand, 2–50 chars |
| `condition` | enum | `NEW` \| `USED` \| `REFURBISHED` |
| `highlights[]` | string[] | 1–10, each 10–100 chars |
| `specifications` | JSON string | Array of `{ name, value }` |
| `overview` | string | Max 10,000 chars |
| `whatInBox` | JSON string | Array of `{ name, quantity }` |
| `freeItems` | JSON string | Array of `{ name, quantity }` |
| `videoType` | enum | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Media center video |
| `hasSizeGuide` | boolean | |
| `availability` | boolean | |
| `price` | number | Min 0.01 |
| `hasOfferPrice` | boolean | |
| `offerPrice` | number | Required when `hasOfferPrice=true`, must be < `price`. Resulting discount must be 5%–80%. |
| `offerValidFrom` | ISO date | Required when `hasOfferPrice=true` |
| `offerValidTo` | ISO date | Required when `hasOfferPrice=true` |
| `stock` | integer | Min 1 |
| `hasPurchaseLimit` | boolean | |
| `purchaseLimit` | integer | Required when `hasPurchaseLimit=true` |
| `hasSellerSku` | boolean | |
| `sellerSku` | string | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | kg, min 0.001 |
| `packageLength` | number | cm, min 0.01 |
| `packageWidth` | number | cm |
| `packageHeight` | number | cm |
| `isImported` | boolean | |
| `importCountryId` | CUID | Required when `isImported=true` |
| `estimatedShippingDays` | integer | 1–30, required when `isImported=true` |
| `warrantyType` | enum | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Required when type ≠ `NO_WARRANTY` |

```bash
# Update and submit for review (default)
curl -X PUT "http://localhost:3000/partners/ecommerce/products/single/<cuid>?action=publish" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{ "price": 130000, "stock": 75 }'

# Update draft without submitting (keeps DRAFT status)
curl -X PUT "http://localhost:3000/partners/ecommerce/products/single/<cuid>?action=draft" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{ "price": 130000, "highlights": ["Fast delivery", "Brand new"] }'
```

---

### GET /partners/ecommerce/products/single/:id — Get Product

```bash
curl "http://localhost:3000/partners/ecommerce/products/single/PR0000000001" \
  -H "Authorization: Bearer <token>"
```

---

### GET /partners/ecommerce/products/single — List Products

| Query Param | Type | Default | Description |
|-------------|------|---------|-------------|
| `status` | ProductStatus | — | Filter by status |
| `search` | string | — | Search in title |
| `categoryId` | CUID | — | Filter by Level 3 category |
| `brandId` | CUID | — | Filter by brand |
| `availability` | boolean | — | Filter by availability |
| `minPrice` | number | — | Min price filter |
| `maxPrice` | number | — | Max price filter |
| `page` | integer | 1 | Page number |
| `limit` | integer | 20 | Items per page (max 100) |
| `sortBy` | string | `createdAt` | `createdAt` \| `updatedAt` \| `title` \| `price` \| `stock` |
| `sortOrder` | string | `desc` | `asc` \| `desc` |
| `startDate` | ISO date | — | Created after |
| `endDate` | ISO date | — | Created before |

```bash
curl "http://localhost:3000/partners/ecommerce/products/single?status=DRAFT&page=1&limit=20" \
  -H "Authorization: Bearer <token>"
```

**Response — 200 OK:**
```json
{
  "data": [
    {
      "id": "clxproduct123",
      "productId": "PR0000000001",
      "title": "Samsung Galaxy S25 Ultra...",
      "status": "APPROVED",
      "availability": true,
      "primaryImage": {
        "mediaFileId": "clx1abc123",
        "mediaFileUrl": "https://..."
      },
      "categoryName": "Smartphones",
      "brandName": "Samsung",
      "price": 125000.00,
      "offerPrice": 119999.99,
      "discountPercentage": 4,
      "stock": 100,
      "createdAt": "2025-02-23T10:00:00.000Z",
      "updatedAt": "2025-02-23T10:00:00.000Z",
      "publishedAt": "2025-02-23T12:00:00.000Z"
    }
  ],
  "total": 45,
  "page": 1,
  "limit": 20,
  "totalPages": 3
}
```

---

## Variable Product API

Base path: `/partners/ecommerce/products/variable`

Variable products have multiple variants (e.g., Color × Size). Variants are organized into 1–3 **Variant Levels** (dimensions), each with multiple **Variant Options**.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/partners/ecommerce/products/variable?action=draft` | Save as draft |
| `POST` | `/partners/ecommerce/products/variable?action=publish` | Submit for review |
| `PUT` | `/partners/ecommerce/products/variable/:id?action=publish` | Update base info and submit for review (default) |
| `PUT` | `/partners/ecommerce/products/variable/:id?action=draft` | Update base info and keep as draft (DRAFT products only) |
| `PUT` | `/partners/ecommerce/products/variable/:id/variants/:variantId` | Update a specific variant |
| `PATCH` | `/partners/ecommerce/products/variable/:id/variants/bulk` | Bulk edit all variants |
| `GET` | `/partners/ecommerce/products/variable/:id` | Get product with all variants |
| `GET` | `/partners/ecommerce/products/variable` | List products |

---

### POST /partners/ecommerce/products/variable — Create Variable Product

**Content-Type:** `multipart/form-data`

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `draft` | `draft` = relaxed validation; `publish` = strict + submits for review |

#### File Fields

| Field | Type | Limit | Notes |
|-------|------|-------|-------|
| `images[]` | image/* | 10 MB each, max 8 | Product-level images — **only** when no variant level has `hasImages=true` |
| `video` | video/mp4 | 100 MB | Required when `videoType=UPLOAD` and no `videoId` |
| `sizeGuideImage` | image/* | 10 MB | Required for publish when `hasSizeGuide=true` |
| `optionImage_{optionIndex}` | image/* | 10 MB each, max 8 | Per-option images for the variant level with `hasImages=true` (e.g., `optionImage_0`, `optionImage_1`) |
| `optionVideo_{optionIndex}` | video/mp4 | 100 MB | Per-option video for the `hasImages=true` level (e.g., `optionVideo_0`) |

> **Image modes are mutually exclusive.** When any variant level has `hasImages=true`, you must use `optionImage_{optionIndex}` file fields. You cannot mix product-level `images[]` / `imageIds[]` with per-option images.

#### Form Fields

**Basic Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `title` | string | Required (min 10) | Required (min 10, max 140) | Base title shared across all variants |
| `categoryLevel3Id` | CUID | Required | Required | Must be Level 3 active category |
| `brandId` | CUID | Optional | One of these required | Existing brand |
| `pendingBrandName` | string | Optional | One of these required | New brand (2–50 chars, goes for admin approval) |
| `condition` | enum | Optional | Required | `NEW` \| `USED` \| `REFURBISHED` |
| `changeTitleWithVariant` | boolean | Optional | Optional | Default `false`. If `true`, variant option names are appended to the base title |

**Media:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `imageIds[]` | CUID[] | Optional | — | Media center images — only when all variant levels have `hasImages=false` |
| `videoType` | enum | Optional | Optional | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | — | — | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Optional | Optional | Media center video (when `videoType=UPLOAD`) |
| `hasSizeGuide` | boolean | Optional | Optional | Default `false`. If `true`, `sizeGuideImage` file required for publish |

**Product Details:**

| Field | Type | Draft | Publish |
|-------|------|-------|---------|
| `highlights[]` | string[] | Optional | Required (1–10, each 10–100 chars) |
| `specifications` | JSON string | Optional | Required (min 1) |
| `overview` | string | Optional | Required (min 50 chars, max 10,000) |
| `whatInBox` | JSON string | Optional | Optional |
| `freeItems` | JSON string | Optional | Optional |

**Availability:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `availability` | boolean | Optional | Optional | Default `true` |

**Import Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `isImported` | boolean | Optional | Optional | Default `false` |
| `importCountryId` | CUID | — | — | Required when `isImported=true` |
| `estimatedShippingDays` | integer | — | — | Required when `isImported=true`, 1–30 |

**Warranty:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `warrantyType` | enum | Optional | Required | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Optional | — | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | Optional | — | Required when type ≠ `NO_WARRANTY`. `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Optional | — | Required when type ≠ `NO_WARRANTY` (min 50 chars) |

---

#### Variant Configuration Fields

**`variantLevels` (JSON string) — defines the variant dimensions:**

| Field | Type | Publish | Notes |
|-------|------|---------|-------|
| `name` | string | Required | Attribute name, max 20 chars (e.g., `"Color"`, `"Size"`) |
| `sortOrder` | integer | Required | 1–3, defines display order |
| `hasImages` | boolean | Optional | Default `false`. Only ONE level may have `hasImages=true` |
| `options[]` | array | Required | Min 2, max 50 options |
| `options[].name` | string | Required | Option name, max 20 chars (e.g., `"Red"`, `"Small"`) |
| `options[].sortOrder` | integer | Optional | Display order within this level |
| `options[].images[]` | array | Optional | Media center images for this option (only when `hasImages=true`). Each: `{ "mediaFileId": "cuid", "sortOrder": 0, "isPrimary": false }` |
| `options[].videoType` | enum | Optional | `YOUTUBE` \| `UPLOAD` |
| `options[].videoUrl` | string | — | Required when `options[].videoType=YOUTUBE` |
| `options[].videoFileId` | CUID | Optional | Media center video (when `options[].videoType=UPLOAD`) |

**`variantLevels` JSON format:**
```json
[
  {
    "name": "Color",
    "sortOrder": 1,
    "hasImages": true,
    "options": [
      { "name": "Red",  "sortOrder": 1, "images": [{ "mediaFileId": "clx1abc123def456ghi789jkl", "isPrimary": true }] },
      { "name": "Blue", "sortOrder": 2, "images": [{ "mediaFileId": "clx2abc123def456ghi789jkl", "isPrimary": true }] }
    ]
  },
  {
    "name": "Size",
    "sortOrder": 2,
    "hasImages": false,
    "options": [
      { "name": "S", "sortOrder": 1 },
      { "name": "M", "sortOrder": 2 },
      { "name": "L", "sortOrder": 3 }
    ]
  }
]
```

> Variants are **auto-generated** from the cartesian product of all level options. For 2 colors × 3 sizes, 6 variants are created automatically with `variantCombination` keys like `"Red|S"`, `"Red|M"`, `"Blue|L"`, etc.

---

**`variants` (JSON string) — per-variant pricing, stock & logistics:**

Each entry sets pricing and package details for one specific variant combination.

| Field | Type | Publish | Notes |
|-------|------|---------|-------|
| `variantCombination` | string | Required | Pipe-separated option names matching `variantLevels`, e.g., `"Red\|S"` |
| `isEnabled` | boolean | Optional | Default `true`. Set to `false` to disable this variant |
| `price` | number | Required | Min 0.01, max 2 decimals |
| `hasOfferPrice` | boolean | Optional | Default `false` |
| `offerPrice` | number | — | Required when `hasOfferPrice=true`, must be < `price` |
| `offerValidFrom` | ISO date | — | Required when `hasOfferPrice=true` |
| `offerValidTo` | ISO date | — | Required when `hasOfferPrice=true` |
| `stock` | integer | Required | Min 0 |
| `hasPurchaseLimit` | boolean | Optional | Default `false` |
| `purchaseLimit` | integer | — | Required when `hasPurchaseLimit=true`, min 1 |
| `hasSellerSku` | boolean | Optional | Default `false` |
| `sellerSku` | string | — | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | Required | kg, min 0.001, max 1000 |
| `packageLength` | number | Required | cm, min 0.01, max 200 |
| `packageWidth` | number | Required | cm, min 0.01, max 200 |
| `packageHeight` | number | Required | cm, min 0.01, max 200 |

**`variants` JSON format:**
```json
[
  {
    "variantCombination": "Red|S",
    "price": 15000,
    "stock": 30,
    "hasSellerSku": true,
    "sellerSku": "NK-RED-S",
    "packageWeight": 0.8,
    "packageLength": 35,
    "packageWidth": 25,
    "packageHeight": 15
  },
  {
    "variantCombination": "Blue|L",
    "price": 16000,
    "stock": 20,
    "packageWeight": 0.9,
    "packageLength": 35,
    "packageWidth": 25,
    "packageHeight": 15
  }
]
```

---

**`variantInfo` (JSON string, optional) — per-variant content overrides:**

Use to give specific variants custom descriptions, highlights, specs, or warranty info. Only include entries for variants that need overrides.

| Field | Type | Notes |
|-------|------|-------|
| `variantCombination` | string | Must match a combination in `variants[]` |
| `customTitle` | string | Override title, 10–200 chars |
| `customHighlights[]` | string[] | 1–10 highlights, each 10–100 chars |
| `customSpecifications[]` | JSON array | Same format as `specifications` |
| `customOverview` | string | 50–10,000 chars |
| `customWhatInBox[]` | JSON array | Same format as `whatInBox` |
| `customFreeItems[]` | JSON array | Same format as `freeItems` |
| `customWarrantyType` | enum | Same values as `warrantyType` |
| `customWarrantyPeriod` | integer | Min 1 |
| `customWarrantyUnit` | enum | `MONTHS` \| `YEARS` |
| `customWarrantyPolicy` | string | Min 50 chars |

---

**Default values (optional) — pre-fill all variants as a starting point:**

These are applied to all auto-generated variants before the seller overrides individual ones via `variants[]`.

| Field | Type | Notes |
|-------|------|-------|
| `defaultPrice` | number | Default price, min 0.01, max 2 decimals |
| `defaultHasOfferPrice` | boolean | Default `false` |
| `defaultOfferPrice` | number | Default offer price (when `defaultHasOfferPrice=true`) |
| `defaultOfferValidFrom` | ISO date | (when `defaultHasOfferPrice=true`) |
| `defaultOfferValidTo` | ISO date | (when `defaultHasOfferPrice=true`) |
| `defaultStock` | integer | Default stock, min 0 |
| `defaultHasPurchaseLimit` | boolean | Default `false` |
| `defaultPurchaseLimit` | integer | (when `defaultHasPurchaseLimit=true`), min 1 |
| `defaultHasSellerSku` | boolean | Default `false` |
| `defaultSellerSku` | string | (when `defaultHasSellerSku=true`), max 50 chars |
| `defaultPackageWeight` | number | kg, min 0.001 |
| `defaultPackageLength` | number | cm, min 0.01 |
| `defaultPackageWidth` | number | cm, min 0.01 |
| `defaultPackageHeight` | number | cm, min 0.01 |

#### Example

```bash
curl -X POST "http://localhost:3000/partners/ecommerce/products/variable?action=draft" \
  -H "Authorization: Bearer <token>" \
  -F "images[]=@product.jpg" \
  -F "title=Nike Air Max Sneakers" \
  -F "categoryLevel3Id=clx3shoes" \
  -F "brandId=clxnikebrand" \
  -F "condition=NEW" \
  -F 'variantLevels=[
    {
      "name": "Color",
      "sortOrder": 1,
      "hasImages": true,
      "options": [
        { "name": "Black", "sortOrder": 1, "imageIds": ["clx1abc123def456ghi789jkl"] },
        { "name": "White", "sortOrder": 2, "imageIds": ["clx2abc123def456ghi789jkl"] }
      ]
    },
    {
      "name": "Size",
      "sortOrder": 2,
      "hasImages": false,
      "options": [
        { "name": "US 8", "sortOrder": 1 },
        { "name": "US 9", "sortOrder": 2 },
        { "name": "US 10", "sortOrder": 3 }
      ]
    }
  ]' \
  -F "defaultPrice=15000" \
  -F "defaultStock=50" \
  -F "packageWeight=0.8" \
  -F "packageLength=35" \
  -F "packageWidth=25" \
  -F "packageHeight=15" \
  -F "warrantyType=NO_WARRANTY"
```

---

### PUT /partners/ecommerce/products/variable/:id — Update Base Product

**Content-Type:** `application/json`

Updates the base product info (shared across all variants). All fields are optional. Partial updates supported.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `publish` | `draft` = save without submitting (only when product is currently `DRAFT`); `publish` = submit for review (default) |

**Status rules:**
- `UNDER_REVIEW` → cannot edit (returns 400)
- `PENDING` → cannot edit (returns 400)
- `DELETED` → cannot edit (returns 400)
- `DRAFT` + `?action=draft` → saves changes, stays `DRAFT` (relaxed validation — pricing rules not enforced)
- `DRAFT` + `?action=publish` → assigns a `productId`, moves to `PENDING`
- All other editable statuses + any action → moves to `PENDING` for re-review

**Updatable Base Fields:**

| Field | Type | Notes |
|-------|------|-------|
| `title` | string | Min 10, max 140 chars |
| `changeTitleWithVariant` | boolean | Toggle variant name suffix |
| `categoryLevel3Id` | CUID | Level 3 active category |
| `brandId` | CUID | Existing brand |
| `pendingBrandName` | string | New brand, 2–50 chars |
| `condition` | enum | `NEW` \| `USED` \| `REFURBISHED` |
| `highlights[]` | string[] | 1–10, each 10–100 chars |
| `specifications` | JSON string | Array of `{ name, value }` |
| `overview` | string | Min 50, max 10,000 chars |
| `whatInBox` | JSON string | Array of `{ name, quantity }` |
| `freeItems` | JSON string | Array of `{ name, quantity }` |
| `videoType` | enum | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Media center video |
| `hasSizeGuide` | boolean | |
| `availability` | boolean | |
| `isImported` | boolean | |
| `importCountryId` | CUID | Required when `isImported=true` |
| `estimatedShippingDays` | integer | 1–30, required when `isImported=true` |
| `warrantyType` | enum | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Min 50 chars, required when type ≠ `NO_WARRANTY` |
| `variantLevels` | JSON string | Update variant level definitions (see POST for structure) |
| `defaultPrice` | number | New default price for all variants |
| `defaultHasOfferPrice` | boolean | |
| `defaultOfferPrice` | number | |
| `defaultOfferValidFrom` | ISO date | |
| `defaultOfferValidTo` | ISO date | |
| `defaultStock` | integer | |
| `defaultHasPurchaseLimit` | boolean | |
| `defaultPurchaseLimit` | integer | |
| `defaultHasSellerSku` | boolean | |
| `defaultSellerSku` | string | Max 50 chars |
| `defaultPackageWeight` | number | kg |
| `defaultPackageLength` | number | cm |
| `defaultPackageWidth` | number | cm |
| `defaultPackageHeight` | number | cm |

```bash
curl -X PUT "http://localhost:3000/partners/ecommerce/products/variable/PR0000000002" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{ "title": "Nike Air Max 2025 Running Shoes", "availability": true }'
```

---

### PUT /partners/ecommerce/products/variable/:id/variants/:variantId — Update Variant

**Content-Type:** `application/json`

All fields are optional. Only the fields you send will be updated.

| Field | Type | Notes |
|-------|------|-------|
| `isEnabled` | boolean | Enable or disable this variant |
| `price` | number | Min 0.01, max 2 decimals |
| `hasOfferPrice` | boolean | Toggle offer price |
| `offerPrice` | number | Required when `hasOfferPrice=true`, must be < `price`. Resulting discount must be 5%–80%. |
| `offerValidFrom` | ISO date | Required when `hasOfferPrice=true` |
| `offerValidTo` | ISO date | Required when `hasOfferPrice=true` |
| `stock` | integer | Min 0 |
| `hasPurchaseLimit` | boolean | Toggle purchase limit |
| `purchaseLimit` | integer | Required when `hasPurchaseLimit=true`, min 1 |
| `hasSellerSku` | boolean | Toggle seller SKU |
| `sellerSku` | string | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | kg, min 0.001, max 1000 |
| `packageLength` | number | cm, min 0.01, max 200 |
| `packageWidth` | number | cm, min 0.01, max 200 |
| `packageHeight` | number | cm, min 0.01, max 200 |

```bash
curl -X PUT "http://localhost:3000/partners/ecommerce/products/variable/PR0000000002/variants/clxvariant123" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "price": 16000,
    "stock": 30,
    "hasSellerSku": true,
    "sellerSku": "NK-AIR-BLK-US9"
  }'
```

---

### PATCH /partners/ecommerce/products/variable/:id/variants/bulk — Bulk Edit Variants

**Content-Type:** `application/json`

Apply the same values to **all** variants at once. All fields are optional — only sent fields are updated across every variant.

| Field | Type | Notes |
|-------|------|-------|
| `price` | number | Min 0.01, max 2 decimals |
| `hasOfferPrice` | boolean | Toggle offer price for all variants |
| `offerPrice` | number | Required when `hasOfferPrice=true` |
| `offerValidFrom` | ISO date | Required when `hasOfferPrice=true` |
| `offerValidTo` | ISO date | Required when `hasOfferPrice=true` |
| `stock` | integer | Min 0 |
| `hasPurchaseLimit` | boolean | Toggle purchase limit |
| `purchaseLimit` | integer | Required when `hasPurchaseLimit=true` |
| `hasSellerSku` | boolean | Toggle seller SKU |
| `sellerSku` | string | Max 50 chars |
| `packageWeight` | number | kg, min 0.001, max 1000 |
| `packageLength` | number | cm, min 0.01, max 200 |
| `packageWidth` | number | cm, min 0.01, max 200 |
| `packageHeight` | number | cm, min 0.01, max 200 |

```bash
curl -X PATCH "http://localhost:3000/partners/ecommerce/products/variable/PR0000000002/variants/bulk" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "price": 15000,
    "stock": 50,
    "packageWeight": 0.8,
    "packageLength": 35,
    "packageWidth": 25,
    "packageHeight": 15
  }'
```

---

### GET /partners/ecommerce/products/variable — List Products

| Query Param | Type | Default | Description |
|-------------|------|---------|-------------|
| `status` | ProductStatus | — | Filter by status |
| `search` | string | — | Search in title |
| `categoryId` | CUID | — | Filter by Level 3 category |
| `brandId` | CUID | — | Filter by brand |
| `availability` | boolean | — | Filter by availability |
| `minPrice` | number | — | Min variant price |
| `maxPrice` | number | — | Max variant price |
| `stockStatus` | string | — | `in_stock` \| `low_stock` \| `out_of_stock` |
| `page` | integer | 1 | |
| `limit` | integer | 20 | Max 100 |
| `sortBy` | string | `createdAt` | `createdAt` \| `updatedAt` \| `title` |
| `sortOrder` | string | `desc` | `asc` \| `desc` |
| `startDate` | ISO date | — | |
| `endDate` | ISO date | — | |

---

## Wholesale Single Product API

Base path: `/partners/ecommerce/products/wholesale-single`

Wholesale Single Products are **B2B products** sold in bulk with **quantity-based or carton-based tiered pricing**. They share all base product fields with Single Product but replace the pricing section with a `discountType` and `priceTiers`.

### Key Differences from Single Product

| Feature | Single Product | Wholesale Single Product |
|---------|---------------|--------------------------|
| Pricing | Single price + optional offer | Price tiers (min 1 tier required) |
| MOQ | No minimum | Auto-derived from first tier |
| Offer price | Supported | Not applicable (tiers provide volume discount) |
| Purchase limit | Optional max per order | Determined by tier structure |
| Target buyers | B2C | B2B |

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/partners/ecommerce/products/wholesale-single?action=draft` | Save as draft |
| `POST` | `/partners/ecommerce/products/wholesale-single?action=publish` | Submit for review |
| `PUT` | `/partners/ecommerce/products/wholesale-single/:id?action=publish` | Update and submit for review (default) |
| `PUT` | `/partners/ecommerce/products/wholesale-single/:id?action=draft` | Update and keep as draft (DRAFT products only) |
| `GET` | `/partners/ecommerce/products/wholesale-single/:id` | Get product details |
| `GET` | `/partners/ecommerce/products/wholesale-single` | List products with filters |

---

### POST /partners/ecommerce/products/wholesale-single — Create Wholesale Product

**Content-Type:** `multipart/form-data`

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `draft` | `draft` = relaxed validation; `publish` = strict + submits for review |

#### File Fields

| Field | Type | Limit | Notes |
|-------|------|-------|-------|
| `images[]` | image/* | 10 MB each, max 8 | Direct upload from device |
| `video` | video/mp4 | 100 MB | Required when `videoType=UPLOAD` and no `videoId` |
| `sizeGuideImage` | image/* | 10 MB | Required for publish when `hasSizeGuide=true` |

#### Form Fields

**Basic Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `title` | string | Required (min 5) | Required (min 10, max 200) | |
| `categoryLevel3Id` | CUID | Required | Required | Must be Level 3 active category |
| `brandId` | CUID | Optional | One of these required | Existing brand |
| `pendingBrandName` | string | Optional | One of these required | New brand (2–50 chars, goes for admin approval) |
| `condition` | enum | Optional | Required | `NEW` \| `USED` \| `REFURBISHED` |

**Media:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `imageIds[]` | CUID[] | Optional | — | Existing media center images |
| `videoType` | enum | Optional | Optional | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | — | — | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Optional | Optional | Media center video (when `videoType=UPLOAD`) |
| `hasSizeGuide` | boolean | Optional | Optional | Default `false`. If `true`, `sizeGuideImage` required for publish |

> **Image Sources:** You can combine direct file uploads (`images[]`) and media center IDs (`imageIds[]`). Total must be 1–8 images.

**Product Details:**

| Field | Type | Draft | Publish |
|-------|------|-------|---------|
| `highlights[]` | string[] | Optional | Required (1–10, each 10–100 chars) |
| `specifications` | JSON string | Optional | Required (min 1) |
| `overview` | string | Optional | Required (min 1 char, max 10,000) |
| `whatInBox` | JSON string | Optional | Optional |
| `freeItems` | JSON string | Optional | Optional |

**Availability:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `availability` | boolean | Optional | Optional | Default `true` |

**Logistics:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `hasSellerSku` | boolean | Optional | Optional | Default `false` |
| `sellerSku` | string | — | — | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | Optional | Required | kg, min 0.001, max 1000 |
| `packageLength` | number | Optional | Required | cm, min 0.01, max 200 |
| `packageWidth` | number | Optional | Required | cm, min 0.01, max 200 |
| `packageHeight` | number | Optional | Required | cm, min 0.01, max 200 |

**Import Info:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `isImported` | boolean | Optional | Optional | Default `false` |
| `importCountryId` | CUID | — | — | Required when `isImported=true` |
| `estimatedShippingDays` | integer | — | — | Required when `isImported=true`, 1–30 |

**Warranty:**

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `warrantyType` | enum | Optional | Required | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Optional | — | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | Optional | — | Required when type ≠ `NO_WARRANTY`. `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Optional | — | Required when type ≠ `NO_WARRANTY` |

#### Wholesale-Specific Fields (replaces price/offerPrice/purchaseLimit)

| Field | Type | Draft | Publish | Notes |
|-------|------|-------|---------|-------|
| `discountType` | enum | Optional | Required | One of 6 types (see below) |
| `priceTiers` | JSON string | Optional | Required (min 1) | Array of tier objects |
| `stock` | integer | Optional | Required | Min 1 |

> `minimumOrderQuantity` is **auto-computed server-side** from the first tier — you do not send it.

---

### Discount Types & Tier Structures

#### 1. `FIXED_PRICE`

Simple unit price that decreases as quantity increases.

**Seller provides per tier:**
- `minQuantity` — minimum order quantity for this tier
- `unitPrice` — price per unit

**Validation rules:**
- `minQuantity` must increase with each tier
- `unitPrice` must decrease with each tier

**JSON format:**
```json
[
  { "minQuantity": 10,  "unitPrice": 500.00 },
  { "minQuantity": 50,  "unitPrice": 450.00 },
  { "minQuantity": 100, "unitPrice": 400.00 }
]
```

---

#### 2. `DISCOUNT_AMOUNT`

Fixed discount amount subtracted from a base unit price.

**Seller provides per tier:**
- `minQuantity`
- `unitPrice` — base unit price
- `discountAmount` — fixed discount in LKR

**Server computes:**
- `finalUnitPrice = unitPrice - discountAmount`

**Validation rules:**
- `minQuantity` must increase with each tier
- `discountAmount` must increase with each tier (more discount for higher qty)
- `discountAmount` must be less than `unitPrice`
- Effective discount (`discountAmount / unitPrice × 100`) must be between 5% and 80%

**JSON format:**
```json
[
  { "minQuantity": 10, "unitPrice": 500.00, "discountAmount": 50.00 },
  { "minQuantity": 50, "unitPrice": 500.00, "discountAmount": 80.00 }
]
```

**Stored response (with computed fields):**
```json
[
  { "minQuantity": 10, "unitPrice": 500.00, "discountAmount": 50.00, "finalUnitPrice": 450.00 },
  { "minQuantity": 50, "unitPrice": 500.00, "discountAmount": 80.00, "finalUnitPrice": 420.00 }
]
```

---

#### 3. `DISCOUNT_PERCENTAGE`

Percentage discount applied to a base unit price.

**Seller provides per tier:**
- `minQuantity`
- `unitPrice` — base unit price
- `discountPercentage` — percentage (5–80)

**Server computes:**
- `finalUnitPrice = unitPrice × (1 - discountPercentage / 100)`

**Validation rules:**
- `minQuantity` must increase with each tier
- `discountPercentage` must be between 5% and 80%
- `discountPercentage` must increase with each tier

**JSON format:**
```json
[
  { "minQuantity": 10, "unitPrice": 500.00, "discountPercentage": 10 },
  { "minQuantity": 50, "unitPrice": 500.00, "discountPercentage": 16 }
]
```

**Stored response:**
```json
[
  { "minQuantity": 10, "unitPrice": 500.00, "discountPercentage": 10, "finalUnitPrice": 450.00 },
  { "minQuantity": 50, "unitPrice": 500.00, "discountPercentage": 16, "finalUnitPrice": 420.00 }
]
```

---

#### 4. `CARTON_FIXED_PRICE`

Carton-based pricing where buyers order by the carton.

**Seller provides per tier:**
- `minCartons` — minimum number of cartons
- `cartonPrice` — price per carton
- `unitsPerCarton` — units in each carton (**must be the same across all tiers**)

**Server computes:**
- `unitPrice = cartonPrice / unitsPerCarton`

**Validation rules:**
- `minCartons` must increase with each tier
- `cartonPrice` must decrease with each tier (lower carton price for higher qty)
- `unitsPerCarton` must be identical across all tiers

**JSON format:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10 },
  { "minCartons": 5, "cartonPrice": 4500.00, "unitsPerCarton": 10 }
]
```

**Stored response:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10, "unitPrice": 500.00 },
  { "minCartons": 5, "cartonPrice": 4500.00, "unitsPerCarton": 10, "unitPrice": 450.00 }
]
```

**MOQ computation:** `minCartons (first tier) × unitsPerCarton = 1 × 10 = 10 units`

---

#### 5. `CARTON_DISCOUNT_AMOUNT`

Carton pricing with a fixed LKR discount per carton.

**Seller provides per tier:**
- `minCartons`
- `cartonPrice` — base price per carton
- `unitsPerCarton` — must be same across all tiers
- `discountAmount` — fixed discount per carton in LKR

**Server computes:**
- `finalCartonPrice = cartonPrice - discountAmount`
- `unitPrice = finalCartonPrice / unitsPerCarton`

**Validation rules:**
- `minCartons` must increase with each tier
- `discountAmount` must increase with each tier
- `discountAmount` must be less than `cartonPrice`
- Effective discount (`discountAmount / cartonPrice × 100`) must be between 5% and 80%
- `unitsPerCarton` must be identical across all tiers

**JSON format:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountAmount": 500.00 },
  { "minCartons": 5, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountAmount": 800.00 }
]
```

**Stored response:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountAmount": 500.00, "unitPrice": 450.00, "finalCartonPrice": 4500.00 },
  { "minCartons": 5, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountAmount": 800.00, "unitPrice": 420.00, "finalCartonPrice": 4200.00 }
]
```

---

#### 6. `CARTON_DISCOUNT_PERCENTAGE`

Carton pricing with a percentage discount per carton.

**Seller provides per tier:**
- `minCartons`
- `cartonPrice` — base price per carton
- `unitsPerCarton` — must be same across all tiers
- `discountPercentage` — percentage (5–80)

**Server computes:**
- `finalCartonPrice = cartonPrice × (1 - discountPercentage / 100)`
- `unitPrice = finalCartonPrice / unitsPerCarton`

**Validation rules:**
- `minCartons` must increase with each tier
- `discountPercentage` must be between 5% and 80%
- `discountPercentage` must increase with each tier
- `unitsPerCarton` must be identical across all tiers

**JSON format:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountPercentage": 10 },
  { "minCartons": 5, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountPercentage": 16 }
]
```

**Stored response:**
```json
[
  { "minCartons": 1, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountPercentage": 10, "unitPrice": 450.00, "finalCartonPrice": 4500.00 },
  { "minCartons": 5, "cartonPrice": 5000.00, "unitsPerCarton": 10, "discountPercentage": 16, "unitPrice": 420.00, "finalCartonPrice": 4200.00 }
]
```

---

### Draft vs Publish Validation (Wholesale)

| Field | Draft | Publish |
|-------|-------|---------|
| `title` | Required (min 5 chars) | Required (min 10, max 200) |
| `categoryLevel3Id` | Required | Required |
| `images` / `imageIds` | At least 1 required | 1–8 required |
| `condition` | Optional | Required |
| `highlights[]` | Optional | Required (1–10) |
| `specifications` | Optional | Required (min 1) |
| `overview` | Optional | Required |
| `discountType` | Optional | Required |
| `priceTiers` | Optional | Required (min 1 tier) |
| `stock` | Optional | Required (min 1) |
| `packageWeight/Length/Width/Height` | Optional | Required |
| `warrantyType` | Optional | Required |

---

### Full Example: FIXED_PRICE Wholesale Product

```bash
curl -X POST "http://localhost:3000/partners/ecommerce/products/wholesale-single?action=publish" \
  -H "Authorization: Bearer <token>" \
  -F "imageIds[]=clx1abc123def456ghi789jkl" \
  -F "title=Premium Ceylon Tea Export Quality 1kg Pack" \
  -F "categoryLevel3Id=clx3tea456ghi789" \
  -F "brandId=clxteabrand123" \
  -F "condition=NEW" \
  -F "highlights[]=Premium Ceylon tea sourced from Nuwara Eliya" \
  -F "highlights[]=Suitable for retail and food service businesses" \
  -F 'specifications=[{"name":"Weight","value":"1kg"},{"name":"Grade","value":"BOPF"}]' \
  -F "overview=High-grade Ceylon tea suitable for bulk purchase by retailers..." \
  -F "availability=true" \
  -F "discountType=FIXED_PRICE" \
  -F 'priceTiers=[
    { "minQuantity": 10, "unitPrice": 850.00 },
    { "minQuantity": 50, "unitPrice": 800.00 },
    { "minQuantity": 100, "unitPrice": 750.00 }
  ]' \
  -F "stock=5000" \
  -F "packageWeight=1.1" \
  -F "packageLength=20" \
  -F "packageWidth=15" \
  -F "packageHeight=10" \
  -F "warrantyType=NO_WARRANTY"
```

### Full Example: CARTON_DISCOUNT_PERCENTAGE

```bash
curl -X POST "http://localhost:3000/partners/ecommerce/products/wholesale-single?action=publish" \
  -H "Authorization: Bearer <token>" \
  -F "imageIds[]=clx1abc123def456ghi789jkl" \
  -F "title=Coconut Oil Commercial Grade 500ml Bottles" \
  -F "categoryLevel3Id=clx3oils789" \
  -F "brandId=clxoilbrand456" \
  -F "condition=NEW" \
  -F "highlights[]=Cold-pressed, pure coconut oil" \
  -F "highlights[]=Ideal for food industry and retail distribution" \
  -F 'specifications=[{"name":"Volume","value":"500ml"},{"name":"Type","value":"Virgin"}]' \
  -F "overview=Premium cold-pressed coconut oil for bulk buyers..." \
  -F "availability=true" \
  -F "discountType=CARTON_DISCOUNT_PERCENTAGE" \
  -F 'priceTiers=[
    { "minCartons": 1,  "cartonPrice": 6000.00, "unitsPerCarton": 12, "discountPercentage": 5  },
    { "minCartons": 5,  "cartonPrice": 6000.00, "unitsPerCarton": 12, "discountPercentage": 10 },
    { "minCartons": 20, "cartonPrice": 6000.00, "unitsPerCarton": 12, "discountPercentage": 15 }
  ]' \
  -F "stock=10000" \
  -F "packageWeight=6.5" \
  -F "packageLength=40" \
  -F "packageWidth=30" \
  -F "packageHeight=25" \
  -F "warrantyType=NO_WARRANTY"
```

### Response — 201 Created

```json
{
  "success": true,
  "message": "Wholesale product submitted for review successfully",
  "data": {
    "id": "clxproduct456",
    "productId": "PR0000000003",
    "productType": "WHOLESALE_SINGLE",
    "title": "Coconut Oil Commercial Grade 500ml Bottles",
    "status": "PENDING",
    "availability": true,
    "discountType": "CARTON_DISCOUNT_PERCENTAGE",
    "priceTiers": [
      {
        "minCartons": 1,
        "cartonPrice": 6000.00,
        "unitsPerCarton": 12,
        "discountPercentage": 5,
        "unitPrice": 475.00,
        "finalCartonPrice": 5700.00
      },
      {
        "minCartons": 5,
        "cartonPrice": 6000.00,
        "unitsPerCarton": 12,
        "discountPercentage": 10,
        "unitPrice": 450.00,
        "finalCartonPrice": 5400.00
      },
      {
        "minCartons": 20,
        "cartonPrice": 6000.00,
        "unitsPerCarton": 12,
        "discountPercentage": 15,
        "unitPrice": 425.00,
        "finalCartonPrice": 5100.00
      }
    ],
    "minimumOrderQuantity": 12,
    "stock": 10000,
    "lowStockThreshold": 5,
    "hasSellerSku": false,
    "packageWeight": 6.5,
    "packageLength": 40,
    "packageWidth": 30,
    "packageHeight": 25,
    "volumetricWeight": 0.24,
    "sellerId": "clxseller123",
    "storeId": "PTS-LK-EC-12345678",
    "createdAt": "2025-02-23T10:00:00.000Z",
    "submittedAt": "2025-02-23T10:00:00.000Z"
  }
}
```

---

### PUT /partners/ecommerce/products/wholesale-single/:id — Update Wholesale Product

**Content-Type:** `application/json`

All fields are optional. Partial updates supported. When updating `priceTiers`, all tier validation and server-side computation runs again (even for draft saves).

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `publish` | `draft` = save without submitting (only when product is currently `DRAFT`); `publish` = submit for review (default) |

**Status rules:**
- `UNDER_REVIEW` → cannot edit (returns 400)
- `PENDING` → cannot edit (returns 400)
- `DELETED` → cannot edit (returns 400)
- `DRAFT` + `?action=draft` → saves changes, stays `DRAFT` (stock vs MOQ check not enforced)
- `DRAFT` + `?action=publish` → assigns a `productId`, moves to `PENDING` (all validations enforced)
- All other editable statuses + any action → moves to `PENDING` for re-review

**Updatable Fields:**

| Field | Type | Notes |
|-------|------|-------|
| `title` | string | Min 10, max 200 chars |
| `categoryLevel3Id` | CUID | Level 3 active category |
| `brandId` | CUID | Existing brand |
| `pendingBrandName` | string | New brand, 2–50 chars |
| `condition` | enum | `NEW` \| `USED` \| `REFURBISHED` |
| `highlights[]` | string[] | 1–10, each 10–100 chars |
| `specifications` | JSON string | Array of `{ name, value }` |
| `overview` | string | Max 10,000 chars |
| `whatInBox` | JSON string | Array of `{ name, quantity }` |
| `freeItems` | JSON string | Array of `{ name, quantity }` |
| `videoType` | enum | `YOUTUBE` \| `UPLOAD` |
| `videoUrl` | string | Required when `videoType=YOUTUBE` |
| `videoId` | CUID | Media center video |
| `hasSizeGuide` | boolean | |
| `availability` | boolean | |
| `discountType` | enum | One of 6 `WholesaleDiscountType` values |
| `priceTiers` | JSON string | Full array of tier objects (replaces existing tiers); structure must match `discountType` |
| `stock` | integer | Min 1 |
| `hasSellerSku` | boolean | |
| `sellerSku` | string | Required when `hasSellerSku=true`, max 50 chars |
| `packageWeight` | number | kg, min 0.001 |
| `packageLength` | number | cm, min 0.01 |
| `packageWidth` | number | cm |
| `packageHeight` | number | cm |
| `isImported` | boolean | |
| `importCountryId` | CUID | Required when `isImported=true` |
| `estimatedShippingDays` | integer | 1–30, required when `isImported=true` |
| `warrantyType` | enum | `NO_WARRANTY` \| `SELLER_WARRANTY` \| `MANUFACTURER_WARRANTY` |
| `warrantyPeriod` | integer | Required when type ≠ `NO_WARRANTY` |
| `warrantyUnit` | enum | `MONTHS` \| `YEARS` |
| `warrantyPolicy` | string | Required when type ≠ `NO_WARRANTY` |

```bash
curl -X PUT "http://localhost:3000/partners/ecommerce/products/wholesale-single/PR0000000003" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "stock": 8000,
    "priceTiers": [
      { "minQuantity": 10,  "unitPrice": 900.00 },
      { "minQuantity": 50,  "unitPrice": 850.00 },
      { "minQuantity": 100, "unitPrice": 800.00 }
    ]
  }'
```

---

### GET /partners/ecommerce/products/wholesale-single/:id — Get Product

```bash
curl "http://localhost:3000/partners/ecommerce/products/wholesale-single/PR0000000003" \
  -H "Authorization: Bearer <token>"
```

---

### GET /partners/ecommerce/products/wholesale-single — List Products

| Query Param | Type | Default | Description |
|-------------|------|---------|-------------|
| `status` | ProductStatus | — | Filter by status |
| `search` | string | — | Search in title |
| `categoryId` | CUID | — | Filter by Level 3 category |
| `brandId` | CUID | — | Filter by brand |
| `discountType` | WholesaleDiscountType | — | Filter by discount type |
| `availability` | boolean | — | Filter by availability |
| `page` | integer | 1 | |
| `limit` | integer | 20 | Max 100 |
| `sortBy` | string | `createdAt` | `createdAt` \| `updatedAt` \| `title` \| `stock` |
| `sortOrder` | string | `desc` | `asc` \| `desc` |
| `startDate` | ISO date | — | |
| `endDate` | ISO date | — | |

```bash
curl "http://localhost:3000/partners/ecommerce/products/wholesale-single?discountType=CARTON_FIXED_PRICE&status=APPROVED" \
  -H "Authorization: Bearer <token>"
```

---

## Wholesale Variable Product API

### Overview

Wholesale Variable Products combine **multi-variant** support with **B2B tiered pricing**. They share all base fields with Variable Product (variant levels, options, per-option images) but replace the per-variant pricing section with a **product-level price tier** configuration (identical to Wholesale Single Product). There is no `changeTitleWithVariant` toggle and no per-variant content overrides.

| Feature | Variable Product | Wholesale Variable Product |
|---------|-----------------|---------------------------|
| Variant levels (1–3) | ✅ | ✅ |
| Per-option images / video | ✅ | ✅ |
| Per-variant price | ✅ | ❌ — tiers are at product level |
| Product-level price tiers | ❌ | ✅ (6 discount types) |
| Per-variant availability | ❌ | ✅ |
| Per-variant stock | ✅ | ✅ |
| Per-variant logistics (SKU, dims) | ✅ | ✅ |
| changeTitleWithVariant | ✅ | ❌ |
| Per-variant content overrides | ✅ | ❌ |

### Endpoints Summary

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/partners/ecommerce/products/wholesale-variable` | Create draft or submit for review |
| `GET` | `/partners/ecommerce/products/wholesale-variable` | List seller's products |
| `GET` | `/partners/ecommerce/products/wholesale-variable/:id` | Get product details |
| `PUT` | `/partners/ecommerce/products/wholesale-variable/:id?action=publish` | Update and submit for review (default) |
| `PUT` | `/partners/ecommerce/products/wholesale-variable/:id?action=draft` | Update and keep as draft (DRAFT products only) |
| `PATCH` | `/partners/ecommerce/products/wholesale-variable/variants/:variantId` | Update a single variant |
| `POST` | `/partners/ecommerce/products/wholesale-variable/:id/bulk-edit` | Bulk update variants |

---

### POST /partners/ecommerce/products/wholesale-variable

Create a new wholesale variable product (save as draft or submit for review).

**Query Parameters**

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `action` | `draft` \| `publish` | `draft` | `draft` = save without validation; `publish` = full validation + submit |

**Content-Type:** `multipart/form-data`

**File Fields**

| Field | Type | Description |
|-------|------|-------------|
| `images` | File[] | Product-level images — only when NO level has `hasImages=true` (max 8, max 10 MB each) |
| `video` | File | Product-level video — only when NO level has `hasImages=true`, and `videoType=UPLOAD` (max 100 MB, MP4) |
| `sizeGuideImage` | File | Size guide image — when `hasSizeGuide=true` (max 10 MB) |
| `optionImage_{idx}` | File[] | Images for the option at index `idx` in the image-bearing level (max 8 per option) |
| `optionVideo_{idx}` | File | Video for the option at index `idx` in the image-bearing level (max 100 MB, MP4) |

**Form Fields — Basic Information**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `title` | string | publish | 10–200 chars |
| `categoryLevel3Id` | string | publish | CUID format |
| `brandId` | string | — | CUID format (mutually exclusive with `pendingBrandName`) |
| `pendingBrandName` | string | — | 2–50 chars |
| `condition` | `NEW` \| `USED` \| `REFURBISHED` | publish | |
| `availability` | boolean | — | Default `true` |

**Form Fields — Media**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `imageIds` | string[] | — | CUIDs of existing media center images |
| `videoType` | `YOUTUBE` \| `UPLOAD` | — | Only when no image-bearing level |
| `videoUrl` | string | when `videoType=YOUTUBE` | Valid YouTube URL |
| `videoId` | string | — | CUID of existing media center video |
| `hasSizeGuide` | boolean | — | Default `false` |

**Form Fields — Product Details**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `highlights` | string[] | publish | 1–10 items, each 10–100 chars |
| `specifications` | JSON string | publish | `[{"name":"...","value":"..."}]` — min 1 item |
| `overview` | string | publish | 1–10,000 chars |
| `whatInBox` | JSON string | — | `[{"name":"...","quantity":1}]` |
| `freeItems` | JSON string | — | `[{"name":"...","quantity":1}]` |

**Form Fields — Wholesale Pricing (product-level, applies to ALL variants)**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `discountType` | `WholesaleDiscountType` | publish | One of 6 values |
| `priceTiers` | JSON string | publish | Array of tier objects (structure depends on `discountType`) |

`priceTiers` format is identical to Wholesale Single Product — see [Price Tier Formats](#price-tier-formats).

**Form Fields — Variant Levels**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `variantLevels` | JSON string | publish | Array of level objects (min 1, max 3) |

`variantLevels` JSON structure:

```json
[
  {
    "name": "Color",
    "sortOrder": 1,
    "hasImages": true,
    "options": [
      {
        "name": "Black",
        "sortOrder": 0,
        "images": [
          { "mediaFileId": "c...", "sortOrder": 0, "isPrimary": true }
        ],
        "videoType": "YOUTUBE",
        "videoUrl": "https://youtube.com/watch?v=..."
      },
      { "name": "White", "sortOrder": 1 }
    ]
  },
  {
    "name": "Storage",
    "sortOrder": 2,
    "hasImages": false,
    "options": [
      { "name": "128GB", "sortOrder": 0 },
      { "name": "256GB", "sortOrder": 1 }
    ]
  }
]
```

**Form Fields — Per-Variant Configuration**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `variants` | JSON string | publish | Array of variant config objects (max 1,000) |

`variants` JSON structure (NO price fields — pricing is product-level):

```json
[
  {
    "variantCombination": "Black|128GB",
    "availability": true,
    "stock": 50,
    "hasSellerSku": true,
    "sellerSku": "BK-128GB-001",
    "packageWeight": 0.350,
    "packageLength": 20.00,
    "packageWidth": 12.00,
    "packageHeight": 2.00
  },
  {
    "variantCombination": "Black|256GB",
    "availability": true,
    "stock": 30,
    "hasSellerSku": false,
    "packageWeight": 0.350,
    "packageLength": 20.00,
    "packageWidth": 12.00,
    "packageHeight": 2.00
  }
]
```

| Variant Field | Type | Required | Constraints |
|---------------|------|----------|-------------|
| `variantCombination` | string | yes | Level option names joined by `\|` e.g. `"Black\|128GB"` |
| `availability` | boolean | — | Default `true` |
| `stock` | integer | yes | ≥ 0 |
| `hasSellerSku` | boolean | — | Default `false` |
| `sellerSku` | string | when `hasSellerSku=true` | Max 50 chars |
| `packageWeight` | number | yes | 0.001–1000 kg (3 decimal places) |
| `packageLength` | number | yes | 0.01–200 cm |
| `packageWidth` | number | yes | 0.01–200 cm |
| `packageHeight` | number | yes | 0.01–200 cm |

**Form Fields — Default Values ("Apply To All Variants")**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `defaultStock` | integer | — | ≥ 0 |
| `defaultHasSellerSku` | boolean | — | Default `false` |
| `defaultSellerSku` | string | — | Max 50 chars |
| `defaultPackageWeight` | number | — | 0.001–1000 kg |
| `defaultPackageLength` | number | — | 0.01–200 cm |
| `defaultPackageWidth` | number | — | 0.01–200 cm |
| `defaultPackageHeight` | number | — | 0.01–200 cm |

**Form Fields — Import Information**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `isImported` | boolean | — | Default `false` |
| `importCountryId` | string | when `isImported=true` | CUID format |
| `estimatedShippingDays` | integer | when `isImported=true` | 1–30 |

**Form Fields — Warranty**

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `warrantyType` | `SELLER` \| `BRAND` \| `NO_WARRANTY` | publish | |
| `warrantyPeriod` | integer | when not `NO_WARRANTY` | ≥ 1 |
| `warrantyUnit` | `DAYS` \| `MONTHS` \| `YEARS` | when not `NO_WARRANTY` | |
| `warrantyPolicy` | string | when not `NO_WARRANTY` | |

**Response — `201 Created`**

```json
{
  "success": true,
  "message": "Wholesale variable product saved as draft successfully",
  "data": { "<WholesaleVariableProductResponseDto>" }
}
```

---

### GET /partners/ecommerce/products/wholesale-variable/:id

Get full details for a single wholesale variable product.

**Response — `200 OK`**

```json
{
  "success": true,
  "data": {
    "id": "clx1...",
    "productId": "WHOLESALE-VAR-LK-0000001",
    "productType": "WHOLESALE_VARIABLE",
    "title": "Samsung Galaxy S24 Ultra",
    "slug": "samsung-galaxy-s24-ultra-wholesale-var-lk-0000001",
    "status": "PENDING",
    "availability": true,
    "discountType": "FIXED_PRICE",
    "priceTiers": [
      { "minQuantity": 5, "unitPrice": 250000 },
      { "minQuantity": 20, "unitPrice": 240000 }
    ],
    "minimumOrderQuantity": 5,
    "imageBearingLevelId": "clx2...",
    "defaultStock": 10,
    "defaultHasSellerSku": false,
    "defaultPackageWeight": 0.35,
    "defaultPackageLength": 20.0,
    "defaultPackageWidth": 12.0,
    "defaultPackageHeight": 2.0,
    "variantLevels": [
      {
        "id": "clx2...",
        "name": "Color",
        "sortOrder": 1,
        "hasImages": true,
        "options": [
          {
            "id": "clx3...",
            "name": "Black",
            "sortOrder": 0,
            "images": [{ "id": "...", "mediaFileId": "...", "mediaFileUrl": "https://...", "sortOrder": 0, "isPrimary": true }],
            "videoType": null,
            "videoUrl": null,
            "videoFileId": null,
            "videoFileUrl": null
          }
        ]
      }
    ],
    "variants": [
      {
        "id": "clx4...",
        "variantName": "Black, 128GB",
        "variantSlug": "black-128gb",
        "level1OptionId": "clx3...",
        "level1OptionName": "Black",
        "level2OptionId": "clx5...",
        "level2OptionName": "128GB",
        "level3OptionId": null,
        "level3OptionName": null,
        "availability": true,
        "stock": 50,
        "lowStockThreshold": 5,
        "hasSellerSku": true,
        "sellerSku": "BK-128GB-001",
        "packageWeight": 0.35,
        "packageLength": 20.0,
        "packageWidth": 12.0,
        "packageHeight": 2.0,
        "volumetricWeight": 0.096,
        "status": "ACTIVE"
      }
    ],
    "totalVariants": 4,
    "totalStock": 180,
    "images": [],
    "highlights": ["...", "..."],
    "specifications": [{ "name": "...", "value": "..." }],
    "overview": "...",
    "warrantyType": "BRAND",
    "warrantyPeriod": 12,
    "warrantyUnit": "MONTHS",
    "status": "PENDING",
    "createdAt": "2025-02-01T00:00:00.000Z",
    "updatedAt": "2025-02-01T00:00:00.000Z"
  }
}
```

---

### GET /partners/ecommerce/products/wholesale-variable

List all wholesale variable products for the authenticated seller.

**Query Parameters**

| Param | Type | Default | Options |
|-------|------|---------|---------|
| `status` | ProductStatus | — | `DRAFT` \| `PENDING` \| `APPROVED` \| `REJECTED` \| `UNDER_REVIEW` |
| `search` | string | — | Searches title |
| `categoryId` | string | — | Level 3 category CUID |
| `brandId` | string | — | Brand CUID |
| `discountType` | WholesaleDiscountType | — | One of 6 values |
| `availability` | boolean | — | |
| `page` | integer | 1 | |
| `limit` | integer | 20 | Max 100 |
| `sortBy` | string | `createdAt` | `createdAt` \| `updatedAt` \| `title` |
| `sortOrder` | string | `desc` | `asc` \| `desc` |
| `startDate` | ISO date | — | |
| `endDate` | ISO date | — | |

**Response — `200 OK`**

```json
{
  "data": [
    {
      "id": "clx1...",
      "productId": "WHOLESALE-VAR-LK-0000001",
      "title": "Samsung Galaxy S24 Ultra",
      "status": "APPROVED",
      "availability": true,
      "primaryImage": { "mediaFileId": "...", "mediaFileUrl": "https://..." },
      "categoryName": "Smartphones",
      "brandName": "Samsung",
      "discountType": "FIXED_PRICE",
      "minimumOrderQuantity": 5,
      "totalVariants": 4,
      "totalStock": 180,
      "createdAt": "2025-02-01T00:00:00.000Z",
      "updatedAt": "2025-02-01T00:00:00.000Z",
      "publishedAt": null
    }
  ],
  "meta": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

---

### PUT /partners/ecommerce/products/wholesale-variable/:id

Update base product info and/or wholesale pricing for a wholesale variable product.

**Content-Type:** `application/json`

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `publish` | `draft` = save without submitting (only when product is currently `DRAFT`); `publish` = submit for review (default) |

**Status rules:**
- `UNDER_REVIEW` → cannot edit (returns 400)
- `PENDING` → cannot edit (returns 400)
- `DELETED` → cannot edit (returns 400)
- `DRAFT` + `?action=draft` → saves changes, stays `DRAFT` (stock vs MOQ check not enforced)
- `DRAFT` + `?action=publish` → assigns a `productId`, moves to `PENDING` (all validations enforced)
- All other editable statuses + any action → moves to `PENDING` for re-review

**Updatable Fields — Basic Information**

| Field | Type | Constraints |
|-------|------|-------------|
| `title` | string | 10–200 chars |
| `categoryLevel3Id` | string | CUID |
| `brandId` | string | CUID |
| `pendingBrandName` | string | 2–50 chars |
| `condition` | ConditionType | |
| `availability` | boolean | |

**Updatable Fields — Media**

| Field | Type | Constraints |
|-------|------|-------------|
| `videoType` | VideoType | |
| `videoUrl` | string | YouTube URL (when `videoType=YOUTUBE`) |
| `videoId` | string | CUID of media center video |
| `hasSizeGuide` | boolean | |

**Updatable Fields — Product Details**

| Field | Type | Constraints |
|-------|------|-------------|
| `highlights` | string[] | 1–10 items, 10–100 chars each |
| `specifications` | object[] | `[{"name":"...","value":"..."}]` |
| `overview` | string | 1–10,000 chars |
| `whatInBox` | object[] | `[{"name":"...","quantity":1}]` |
| `freeItems` | object[] | `[{"name":"...","quantity":1}]` |

**Updatable Fields — Wholesale Pricing**

| Field | Type | Constraints |
|-------|------|-------------|
| `discountType` | WholesaleDiscountType | Changing type requires new `priceTiers` |
| `priceTiers` | object[] | Re-validates entire tier set |

**Updatable Fields — Default Values**

| Field | Type | Constraints |
|-------|------|-------------|
| `defaultStock` | integer | ≥ 0 |
| `defaultHasSellerSku` | boolean | |
| `defaultSellerSku` | string | Max 50 chars |
| `defaultPackageWeight` | number | 0.001–1000 |
| `defaultPackageLength` | number | 0.01–200 |
| `defaultPackageWidth` | number | 0.01–200 |
| `defaultPackageHeight` | number | 0.01–200 |

**Updatable Fields — Import**

| Field | Type | Constraints |
|-------|------|-------------|
| `isImported` | boolean | |
| `importCountryId` | string | CUID |
| `estimatedShippingDays` | integer | 1–30 |

**Updatable Fields — Warranty**

| Field | Type | Constraints |
|-------|------|-------------|
| `warrantyType` | WarrantyType | |
| `warrantyPeriod` | integer | ≥ 1 |
| `warrantyUnit` | WarrantyUnit | |
| `warrantyPolicy` | string | |

**Response — `200 OK`**

```json
{
  "success": true,
  "message": "Wholesale variable product updated successfully",
  "data": { "<WholesaleVariableProductResponseDto>" }
}
```

---

### PATCH /partners/ecommerce/products/wholesale-variable/variants/:variantId

Update a single variant's per-variant settings (availability, stock, SKU, logistics). **No price fields** — pricing is always at product level.

**Content-Type:** `application/json`

**Updatable Fields**

| Field | Type | Constraints |
|-------|------|-------------|
| `availability` | boolean | Per-variant availability toggle |
| `stock` | integer | ≥ 0 |
| `hasSellerSku` | boolean | Set `false` to clear SKU |
| `sellerSku` | string | Max 50 chars (required when `hasSellerSku=true`) |
| `packageWeight` | number | 0.001–1000 kg |
| `packageLength` | number | 0.01–200 cm |
| `packageWidth` | number | 0.01–200 cm |
| `packageHeight` | number | 0.01–200 cm |

**volumetricWeight** is automatically recalculated when any dimension is updated: `(L × W × H) / 5000`.

**Response — `200 OK`**

```json
{
  "success": true,
  "message": "Variant updated successfully",
  "data": {
    "id": "clx4...",
    "variantName": "Black, 128GB",
    "availability": true,
    "stock": 45,
    "hasSellerSku": true,
    "sellerSku": "BK-128GB-001",
    "packageWeight": 0.35,
    "packageLength": 20.0,
    "packageWidth": 12.0,
    "packageHeight": 2.0,
    "volumetricWeight": 0.096,
    "status": "ACTIVE",
    "updatedAt": "2025-02-01T12:00:00.000Z"
  }
}
```

---

### POST /partners/ecommerce/products/wholesale-variable/:id/bulk-edit

Bulk update per-variant settings for multiple (or all) variants at once.

**Content-Type:** `application/json`

**Request Body**

| Field | Type | Description |
|-------|------|-------------|
| `variantIds` | string[] | Optional — specific variant IDs. Omit to apply to ALL variants. |
| `availability` | boolean | Per-variant availability toggle |
| `stock` | integer | ≥ 0 |
| `hasSellerSku` | boolean | Set `false` to clear SKU on all selected variants |
| `sellerSku` | string | Max 50 chars (required when `hasSellerSku=true`) |
| `packageWeight` | number | 0.001–1000 kg |
| `packageLength` | number | 0.01–200 cm |
| `packageWidth` | number | 0.01–200 cm |
| `packageHeight` | number | 0.01–200 cm |
| `resetToDefaults` | boolean | When `true`, resets selected variants to product-level defaults; all other fields ignored |

**Response — `200 OK`**

```json
{
  "success": true,
  "message": "4 variant(s) updated successfully",
  "data": {
    "success": true,
    "updatedCount": 4,
    "failedCount": 0,
    "errors": []
  }
}
```

---

## Common Concepts

### Image Handling

All product types support the same two image sources that can be used individually or combined:

| Source | Field | Notes |
|--------|-------|-------|
| Direct upload | `images[]` | Uploads to Cloudflare R2 via media center |
| Media center | `imageIds[]` | References existing files by CUID |

- Total images: 1–8 per product
- Files: image/* MIME types only, max 10 MB each
- Media center files must have `processingStatus = COMPLETED`
- First image is automatically set as primary

### Brand Handling

- **Existing brand:** Send `brandId` (CUID of an active brand)
- **New brand:** Send `pendingBrandName` (submitted for admin approval alongside the product)
- Publish requires one of the two

### Volumetric Weight

Auto-computed server-side for all product types:

```
volumetricWeight = (packageLength × packageWidth × packageHeight) / 5000
```

Result stored in kg with 3 decimal places.

### MOQ (Minimum Order Quantity) — Wholesale Only

Auto-derived from the first price tier:

| Discount Type | MOQ Formula |
|---------------|-------------|
| `FIXED_PRICE`, `DISCOUNT_AMOUNT`, `DISCOUNT_PERCENTAGE` | First tier's `minQuantity` |
| `CARTON_FIXED_PRICE`, `CARTON_DISCOUNT_AMOUNT`, `CARTON_DISCOUNT_PERCENTAGE` | First tier's `minCartons × unitsPerCarton` |

---

## Product Lifecycle

```
Seller action           → Status
─────────────────────────────────────────────────────
Save as draft           → DRAFT
Submit for review       → PENDING
Admin claims            → UNDER_REVIEW
Admin approves          → APPROVED  (published, visible to buyers)
Admin rejects           → REJECTED
Seller resubmits        → PENDING   (back into review queue)
Seller disables         → INACTIVE
Stock below threshold   → OUT_OF_STOCK  (retail: stock=0; wholesale: stock<MOQ)
Soft delete             → DELETED
Admin flags violation   → VIOLATION
```

**Edit restrictions by status:**

| Status | Seller Can Edit | Notes |
|--------|----------------|-------|
| `DRAFT` | Yes | Supports `?action=draft` to keep as draft |
| `REJECTED` | Yes | Always moves to `PENDING` on PUT |
| `APPROVED` | Yes | Always moves to `PENDING` on PUT |
| `INACTIVE` | Yes | Always moves to `PENDING` on PUT |
| `PENDING` | No (returns 400) | Already in review queue |
| `UNDER_REVIEW` | No (returns 400) | Admin is currently reviewing |
| `DELETED` | No (returns 400) | Restore first |

---

## Error Handling

### HTTP Status Codes

| Code | Description |
|------|-------------|
| `200 OK` | Success |
| `201 Created` | Product created |
| `400 Bad Request` | Validation error |
| `401 Unauthorized` | Missing/invalid token |
| `403 Forbidden` | No permission |
| `404 Not Found` | Product not found |
| `500 Internal Server Error` | Server error |

### Error Response Format

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

### Common Errors

| Scenario | Code | Message |
|----------|------|---------|
| No images provided | 400 | `At least one image is required. Provide image files and/or imageIds from media center.` |
| Too many images | 400 | `Maximum 8 images allowed. You provided 10.` |
| Image too large | 400 | `Image "file.jpg" exceeds 10MB limit` |
| Invalid file type | 400 | `Only image files are allowed for images` |
| Media file not found | 400 | `Some media files not found` |
| Media file ownership | 403 | `Media file clx1abc123 does not belong to you` |
| File still processing | 400 | `Media file clx1abc123 is still processing` |
| Video required | 400 | `Video is required when video type is UPLOAD. Provide a video file or videoId.` |
| Size guide required | 400 | `Size guide image is required when hasSizeGuide is true` |
| Invalid YouTube URL | 400 | `Invalid YouTube URL format` |
| Not Level 3 category | 400 | `Category must be a Level 3 (leaf) category` |
| Registration incomplete | 400 | `Please complete seller registration before creating products` |
| Under review — no edit | 400 | `Product is under review and cannot be edited` |
| Already pending — no edit | 400 | `Product is already submitted for review and cannot be edited` |
| Wrong seller | 403 | `You do not have permission to update this product` |
| Offer price >= price | 400 | `Offer price must be less than regular price` |
| Tier quantity not increasing | 400 | `The minimum quantity for each tier must be higher than the previous tier` |
| Tier price not decreasing | 400 | `The unit price for each tier must be lower than the previous tier` |
| Tier discount not increasing | 400 | `The discount amount for each tier must be higher than the previous tier` |
| Carton units mismatch | 400 | `Units per carton must remain the same across all tiers` |
| Discount >= price | 400 | `Tier 1: discountAmount must be less than unitPrice` |

---

## Edit & Resubmit Flow

### How Editing Works

`PUT` update endpoints support an `?action=draft|publish` query parameter (default: `publish`).

| Current Status | `?action=draft` | `?action=publish` (default) |
|---|---|---|
| `DRAFT` | Stays `DRAFT` ✅ | Assigns `productId`, moves to `PENDING` ✅ |
| `REJECTED` | Ignored — moves to `PENDING` ✅ | → `PENDING` ✅ |
| `VIOLATION` | Ignored — moves to `PENDING` ✅ | → `PENDING` ✅ |
| `APPROVED` | Ignored — moves to `PENDING` ✅ | → `PENDING` ✅ |
| `INACTIVE` | Ignored — moves to `PENDING` ✅ | → `PENDING` ✅ |
| `OUT_OF_STOCK` | Ignored — moves to `PENDING` ✅ | → `PENDING` ✅ |
| `PENDING` | ❌ 400 — already in queue | ❌ 400 — already in queue |
| `UNDER_REVIEW` | ❌ 400 — admin reviewing | ❌ 400 — admin reviewing |
| `DELETED` | ❌ 400 — restore first | ❌ 400 — restore first |

**When `action=publish` (or omitted) on a successful PUT:**
- `status` → `PENDING`
- `submittedAt` → current time
- `productId` → assigned if product was `DRAFT` with no prior `productId`
- `slug` → regenerated with the new `productId` (draft-to-publish transition)
- `fieldDecisions`, `reviewedBy`, `reviewedAt`, `reviewNotes`, `rejectionReasons`, `rejectionCustomReason`, `claimedBy`, `claimedAt` → cleared

**When `action=draft` on a DRAFT product:**
- `status` → stays `DRAFT`
- `productId` → stays `null`
- Pricing rules (offer price discount %, stock vs MOQ) are **not** enforced
- `priceTiers` (wholesale) are still validated and computed if provided

### Edit Endpoints (PUT)

| Product Type | Endpoint |
|---|---|
| Single | `PUT /partners/ecommerce/products/single/:id` |
| Variable | `PUT /partners/ecommerce/products/variable/:id` |
| Variable — single variant | `PATCH /partners/ecommerce/products/variable/variants/:variantId` |
| Wholesale Single | `PUT /partners/ecommerce/products/wholesale-single/:id` |
| Wholesale Variable | `PUT /partners/ecommerce/products/wholesale-variable/:id` |
| Wholesale Variable — single variant | `PATCH /partners/ecommerce/products/wholesale-variable/variants/:variantId` |

> **Note:** `PATCH /variants/:variantId` edits a single variant combination without triggering a full product re-review — it is used only for per-variant stock/logistics adjustments, not content changes.

### Resubmit (No Body)

**POST** `/partners/ecommerce/products/:id/resubmit`

Use this when a `REJECTED` or `VIOLATION` product needs to be resubmitted **without any content changes**. No body required — it only resets the review state and sets status to `PENDING`.

If the seller also wants to edit the product, they should use the `PUT` endpoint above instead — it handles both edit + resubmit in one call.

---

## Changelog

### Version 3.1.0 (July 2026)

**New Features:**
- Added `?action=draft|publish` query parameter to all four `PUT` update endpoints (Single, Variable, Wholesale Single, Wholesale Variable)
  - `?action=draft` — saves changes without submitting for review; only effective when the product is currently in `DRAFT` status; ignored for all other editable statuses (always moves to `PENDING`)
  - `?action=publish` — default behaviour (backwards-compatible); submits for review immediately
- **Draft-to-publish via PUT**: when a `DRAFT` product is updated with `?action=publish`, it now correctly receives a formatted `productId` and a regenerated `slug` (previously these were only assigned on `POST ?action=publish`)
- Relaxed validations for `?action=draft` on PUT:
  - Offer price discount % range (5%–80%) not enforced
  - Stock vs MOQ constraint (wholesale) not enforced
  - Price tier validation is still run when `priceTiers` are provided

**No breaking changes** — the default is `publish`, matching the prior behaviour.

---

### Version 2.0.0 (February 2025)

**New Features:**
- Added **Variable Product** (`/partners/ecommerce/products/variable`) with full multi-variant support
  - Up to 3 variant levels (e.g., Color, Size, Material)
  - Auto-generated variant combinations (cartesian product)
  - Per-variant pricing, stock, and logistics
  - Bulk edit all variants at once
  - Per-level image assignment
- Added **Wholesale Single Product** (`/partners/ecommerce/products/wholesale-single`) with 6 discount types:
  - `FIXED_PRICE` — tier by unit price
  - `DISCOUNT_AMOUNT` — fixed LKR discount per unit
  - `DISCOUNT_PERCENTAGE` — percentage discount per unit
  - `CARTON_FIXED_PRICE` — tier by carton price
  - `CARTON_DISCOUNT_AMOUNT` — fixed LKR discount per carton
  - `CARTON_DISCOUNT_PERCENTAGE` — percentage discount per carton
  - Server-side computation of all derived fields (`finalUnitPrice`, `finalCartonPrice`, `unitPrice`)
  - Auto-derived MOQ from first price tier
  - Full tier validation per discount type
- Updated base URL documentation (no `/api` prefix)

**Schema Changes:**
- Expanded `WholesaleSingleProduct` model with stock, logistics, and pricing fields
- Added `WholesaleDiscountType` enum

---

### Version 1.3.0 (January 2025)

**New Features:**
- Added `hasOfferPrice` boolean toggle — when `true`, `offerPrice` + date fields required
- Added `hasSellerSku` boolean toggle — when `true`, `sellerSku` required
- Added `hasPurchaseLimit` boolean toggle — when `true`, `purchaseLimit` required

---

### Version 1.2.0 (January 2025)

**New Features:**
- `imageIds[]` now uses CUID format instead of `MFL-LK-EC-XXXXXXXX`
- Added video file upload (`videoType=UPLOAD`, `video` field)
- Added `videoId` to select existing video from media center
- Added YouTube URL validation
- Added `hasSizeGuide` + `sizeGuideImage` file upload
- Added `importCountryId` validation against Country master data

**Breaking Changes:**
- `imageIds[]` now expects CUID format
- `sizeGuideUrl` removed; replaced with `hasSizeGuide` + `sizeGuideImage` file upload

---

### Version 1.1.0 (January 2025)

**New Features:**
- Hybrid image upload: combine direct file uploads + media center IDs
- `?action=draft|publish` query parameter
- Draft mode with relaxed validation

---

---

### Version 3.0.0 (February 2026)

**New Features:**
- Added **Wholesale Variable Product** (`/partners/ecommerce/products/wholesale-variable`):
  - Multi-variant (1–3 levels) + B2B tiered pricing
  - Product-level price tiers (same 6 discount types as Wholesale Single)
  - Per-variant: `availability` toggle, `stock`, `hasSellerSku`, `sellerSku`, `packageWeight/Length/Width/Height`
  - Bulk edit endpoint for all variants
  - Per-option images/video on image-bearing level
  - `resetToDefaults` bulk operation using product-level default values
  - New Prisma models: `WholesaleVariableProduct`, `WholesaleVariantLevel`, `WholesaleVariantOption`, `WholesaleVariantOptionImage`, `WholesaleProductVariant`

**Schema Changes:**
- Added `WHOLESALE_VARIABLE` value to `ProductType` enum
- Added 5 new database tables: `wholesale_variable_products`, `wholesale_variant_levels`, `wholesale_variant_options`, `wholesale_variant_option_images`, `wholesale_product_variants`

---

**Version:** 3.0.0
**Last Updated:** February 2026
