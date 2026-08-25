# Marketplace API Documentation

## Overview

Public-facing endpoints for buyers to browse, search, and view products and sellers. Only `APPROVED` + `availability: true` products are returned.

## Base URL
```
http://localhost:3000
```
> No global `/api` prefix. All routes start with `/marketplace`.

## Authentication

Most marketplace endpoints are **public** — no token required.

| Endpoint | Auth |
|---|---|
| All except `GET /marketplace/products/:id` | Public — no token |
| `GET /marketplace/products/:id` | Optional JWT (`Authorization: Bearer <token>`) — used only for view deduplication per user |

---

## Endpoints Summary

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/marketplace/products` | Browse product catalog |
| GET | `/marketplace/products/categories/:categoryId` | Products by Level-3 category ID (paginated) |
| GET | `/marketplace/products/brands/:brandId` | Products by brand ID (paginated) |
| GET | `/marketplace/products/:id` | Full product detail (type-aware) |
| GET | `/marketplace/products/:id/quick-add` | Lightweight popup data for add-to-cart (variable products only) |
| GET | `/marketplace/products/:id/related` | Related products |
| GET | `/marketplace/sellers/:sellerId` | Seller / store profile |
| GET | `/marketplace/sellers/:sellerId/products` | Seller's products (paginated) |

---

## 1. Product Catalog

### `GET /marketplace/products`

Returns a paginated list of approved products with filtering and sorting.

#### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `search` | string | No | — | Full-text search on title, brand name, and search keywords |
| `categoryId` | string | No | — | Level 1, 2, or 3 category ID — filters by all leaf categories underneath |
| `brandIds` | string | No | — | Comma-separated brand IDs, e.g. `id1,id2` |
| `sellerId` | string | No | — | Filter by seller account ID |
| `minPrice` | number | No | — | Min price — applies to SINGLE and VARIABLE only (see note) |
| `maxPrice` | number | No | — | Max price — applies to SINGLE and VARIABLE only (see note) |
| `sortBy` | enum | No | `relevance` when `search` present, `newest` otherwise | `newest` \| `relevance` \| `popular` \| `price_asc` \| `price_desc` |
| `page` | number | No | `1` | 1-based page number |
| `limit` | number | No | `20` | Items per page (max 100) |

**`sortBy` behaviour:**

| Value | Behaviour |
|---|---|
| `relevance` | In-memory score: exact title → starts-with → contains → trigram match. Tiebreak: `viewCount` desc. Default when `search` is present. |
| `newest` | DB-level `publishedAt DESC`. Default when no `search`. |
| `popular` | DB-level `viewCount DESC`. |
| `price_asc` | In-memory sort by effective display price low → high. |
| `price_desc` | In-memory sort by effective display price high → low. |

**Two-pass typo-tolerant search:**
1. Pass 1 — fast `ILIKE` on `title`, `titleLower`, `searchKeywords`, `brand.name`.
2. Pass 2 — only if Pass 1 returns 0 results: PostgreSQL `pg_trgm` `word_similarity` on `LOWER(title)` (threshold `> 0.2`). Enables typo correction (e.g. `smrtphne` → `Smartphone`). All other active filters (category, price, brand, seller) are preserved in Pass 2.

> **Price filter note:** For `VARIABLE` products, price is matched against any **enabled variant** price. `WHOLESALE_SINGLE` and `WHOLESALE_VARIABLE` store pricing as JSON tiers and are excluded when `minPrice`/`maxPrice` is active.

#### Response

```json
{
  "data": [
    {
      "id": "clxyz123",
      "productId": "PR-LK-EC-0000001",
      "productType": "SINGLE",
      "title": "iPhone 15 Pro Max 256GB",
      "slug": "iphone-15-pro-max-256gb",
      "condition": "NEW",
      "displayPrice": 1499.99,
      "offerPrice": 1399.99,
      "currency": "LKR",
      "availability": true,
      "primaryImage": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailImage": "https://s3.amazonaws.com/.../thumb.jpg",
      "images": [
        {
          "url": "https://s3.amazonaws.com/.../image.jpg",
          "thumbnailUrl": "https://s3.amazonaws.com/.../thumb.jpg",
          "isPrimary": true,
          "sortOrder": 0
        },
        {
          "url": "https://s3.amazonaws.com/.../image-2.jpg",
          "thumbnailUrl": "https://s3.amazonaws.com/.../image-2-thumb.jpg",
          "isPrimary": false,
          "sortOrder": 1
        }
      ],
      "category": {
        "level1": { "id": "cat_l1_1", "name": "Electronics" },
        "level2": { "id": "cat_l2_1", "name": "Mobile Phones" },
        "level3": { "id": "cat_l3_1", "name": "Smartphones" }
      },
      "brand": { "id": "brand_1", "name": "Apple" },
      "seller": {
        "id": "seller_1",
        "storeName": "TechHub Store",
        "storeId": "PTS-LK-EC-0001"
      },
      "publishedAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 150,
    "page": 1,
    "limit": 20,
    "totalPages": 8,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**`displayPrice` semantics by product type:**

| Product Type | `displayPrice` | `offerPrice` |
|---|---|---|
| `SINGLE` | `singleProduct.price` | `offerPrice` if `hasOfferPrice=true`, else `null` |
| `VARIABLE` | Price of cheapest enabled variant | Offer price of that variant if set, else `null` |
| `WHOLESALE_SINGLE` | First tier's effective per-unit price | `null` |
| `WHOLESALE_VARIABLE` | First tier's effective per-unit price | `null` |

**`images` source by product type:**

| Product Type | `images[]` source |
|---|---|
| `SINGLE` | All product-level images ordered by `sortOrder` |
| `VARIABLE` | All images of the cheapest enabled variant's option (image-bearing level) |
| `WHOLESALE_SINGLE` | All product-level images ordered by `sortOrder` |
| `WHOLESALE_VARIABLE` | All images of the first option of the image-bearing level |

`primaryImage` / `thumbnailImage` — derived from `images` (entry where `isPrimary: true`, falling back to `images[0]`). Use for the static card thumbnail. Use `images[]` to power the card image slider.

#### Status Codes
- `200` — Success
- `400` — Invalid query parameters

---

## 2. Products by Category

### `GET /marketplace/products/categories/:categoryId`

Returns paginated approved products for a **Level-3** category, sorted newest first.

`:categoryId` must be the internal CUID of a Level-3 (leaf) category. Returns `400` if the category is Level 1 or 2.

#### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `search` | string | No | — | Filter by title, brand, or keywords |
| `page` | number | No | `1` | 1-based page number |
| `limit` | number | No | `20` | Items per page (max 100) |

#### Response

```json
{
  "category": {
    "id": "cat_l3_1",
    "name": "Smartphones",
    "slug": "smartphones",
    "iconUrl": "https://s3.amazonaws.com/.../icon.png"
  },
  "data": [
    {
      "id": "clxyz123",
      "productId": "VAR-LK-A1B2C3D",
      "productType": "VARIABLE",
      "title": "Samsung Galaxy S24 Ultra",
      "slug": "samsung-galaxy-s24-ultra",
      "condition": "NEW",
      "displayPrice": 1999.99,
      "offerPrice": null,
      "currency": "LKR",
      "availability": true,
      "primaryImage": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailImage": "https://s3.amazonaws.com/.../thumb.jpg",
      "images": [ /* image array */ ],
      "category": {
        "level1": { "id": "cat_l1_1", "name": "Electronics" },
        "level2": { "id": "cat_l2_1", "name": "Mobile Phones" },
        "level3": { "id": "cat_l3_1", "name": "Smartphones" }
      },
      "brand": { "id": "brand_1", "name": "Samsung" },
      "seller": {
        "id": "seller_1",
        "storeName": "TechHub Store",
        "storeId": "PTS-LK-EC-0001"
      },
      "publishedAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 48,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}
```

#### Status Codes
- `200` — Success
- `400` — Category is not Level 3
- `404` — Category not found or inactive

---

## 3. Products by Brand

### `GET /marketplace/products/brands/:brandId`

Returns paginated approved products for a specific brand, sorted newest first.

`:brandId` must be the internal CUID of an active brand. Returns `404` if the brand is not found or inactive.

#### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `search` | string | No | — | Filter by title, brand, or keywords |
| `page` | number | No | `1` | 1-based page number |
| `limit` | number | No | `20` | Items per page (max 100) |

#### Response

```json
{
  "brand": {
    "id": "clxyz...",
    "name": "Samsung",
    "logoUrl": "https://cdn.portal.lk/brands/samsung.png"
  },
  "data": [
    {
      "id": "clxyz123",
      "productId": "VAR-LK-A1B2C3D",
      "productType": "VARIABLE",
      "title": "Samsung Galaxy S24 Ultra",
      "slug": "samsung-galaxy-s24-ultra",
      "condition": "NEW",
      "displayPrice": 1999.99,
      "offerPrice": null,
      "currency": "LKR",
      "availability": true,
      "primaryImage": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailImage": "https://s3.amazonaws.com/.../thumb.jpg",
      "isWishlisted": false
    }
  ],
  "pagination": {
    "total": 24,
    "page": 1,
    "limit": 20,
    "totalPages": 2,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**Notes**:
- `logoUrl` is `null` if the brand has no logo set
- `isWishlisted` is always `false` for guests; accurate for logged-in users (optional JWT)
- To get brand IDs, use `GET /marketplace/home/brands`

#### Status Codes
- `200` — Success
- `404` — Brand not found or inactive

Curl example:
```bash
curl "http://localhost:3000/marketplace/products/brands/<brandId>?page=1&limit=20"
```

---

## 4. Product Detail

### `GET /marketplace/products/:id`

Returns full product detail. The response shape is **type-aware** — the base fields are always present, and exactly one of the four type-specific blocks (`singleDetails`, `variableDetails`, `wholesaleSingleDetails`, `wholesaleVariableDetails`) will be non-null depending on `productType`.

`:id` accepts either the public `productId` (e.g. `VAR-LK-A1B2C3D`) or the internal CUID.

#### Headers (optional)

| Header | Description |
|---|---|
| `Authorization: Bearer <token>` | Buyer JWT — used to deduplicate view counts per user (1 view per 24 h) |
| `X-Guest-ID: <uuid>` | Guest device ID — used to deduplicate view counts for unauthenticated users |

#### Base Response (all product types)

```json
{
  "id": "clxyz123",
  "productId": "VAR-LK-A1B2C3D",
  "productType": "VARIABLE",
  "title": "Men's Classic T-Shirt",
  "slug": "mens-classic-t-shirt",
  "condition": "NEW",
  "highlights": ["100% Cotton fabric", "Machine washable"],
  "specifications": { "Material": "100% Cotton", "Fit": "Regular" },
  "overview": "<p>A classic everyday t-shirt...</p>",
  "whatInBox": [{ "name": "T-Shirt", "quantity": 1 }],
  "freeItems": null,
  "warranty": {
    "type": "NO_WARRANTY",
    "period": null,
    "unit": null,
    "policy": null
  },
  "hasSizeGuide": true,
  "sizeGuideImageUrl": "https://s3.amazonaws.com/.../size-guide.jpg",
  "videoType": "YOUTUBE",
  "videoUrl": "https://youtube.com/watch?v=abc123",
  "images": [
    {
      "url": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailUrl": "https://s3.amazonaws.com/.../thumb.jpg",
      "isPrimary": true,
      "sortOrder": 0
    }
  ],
  "category": {
    "level1": { "id": "cat_l1_1", "name": "Clothing" },
    "level2": { "id": "cat_l2_1", "name": "Men's Clothing" },
    "level3": { "id": "cat_l3_1", "name": "T-Shirts" }
  },
  "brand": { "id": "brand_1", "name": "ComfortWear" },
  "seller": {
    "id": "seller_123",
    "storeName": "FashionHub LK",
    "storeId": "STORE-FASH01",
    "logo": "https://s3.amazonaws.com/.../logo.jpg",
    "banner": "https://s3.amazonaws.com/.../banner.jpg",
    "description": "Your one-stop shop for fashion.",
    "isHolidayMode": false,
    "holidayModeEndDate": null,
    "joinedAt": "2024-01-15T08:00:00.000Z"
  },
  "shipping": {
    "isImported": false,
    "importCountry": null,
    "estimatedShippingDays": 3
  },
  "returnPolicy": {
    "conditionCode": "C2",
    "returnable": true,
    "tag": {
      "type": "B",
      "title": "14 Days Return Window",
      "description": "Change of mind is not an accepted reason for returns. Please check the product details carefully before making your purchase."
    },
    "conditionText": "The product must be unworn, unwashed, and unaltered, with all original tags still attached. Trying the item on to check fit counts as unworn.",
    "returnWindowDays": 14,
    "validReturnReasons": [
      "Wrong Item Received", "Damaged or Defective Product", "Product Does Not Match Its Listing",
      "Incomplete Product or Missing Parts", "Expired Products", "Empty Package Received",
      "One or More Items Missing from Your Order", "Counterfeit or Fake Products",
      "Order Not Received but Marked as Delivered", "Sizing Issues with Fashion Products"
    ],
    "exceptionNote": null
  },
  "delivery": {
    "deliverTo": {
      "id": "cmo8ppp6m0001w11wf9lhjsw4",
      "userId": "cmj85vgip000gw1i0ph9m0okb",
      "type": "WORK",
      "isDefault": true,
      "contactName": "Nimal Silva",
      "contactNumber": "0712345678",
      "addressLine1": "Level 5, World Trade Center",
      "addressLine2": null,
      "countryId": "cmizwmzgd0000w1007bnywncg",
      "provinceId": "cmizwmzgs0002w100taxuyr9p",
      "districtId": "cmizwmzhr000mw100omvpti1g",
      "cityId": "cmizwmzk60036w1009l2dsmm9",
      "createdAt": "2026-04-21T14:21:45.023Z",
      "updatedAt": "2026-05-12T13:40:21.510Z",
      "country": { "id": "cmizwmzgd0000w1007bnywncg", "name": "Sri Lanka", "code": "LK", "phoneCode": "+94", "flagEmoji": "🇱🇰" },
      "province": { "id": "cmizwmzgs0002w100taxuyr9p", "name": "Western", "code": "WP" },
      "district": { "id": "cmizwmzhr000mw100omvpti1g", "name": "Colombo", "code": "CMB" },
      "city": { "id": "cmizwmzk60036w1009l2dsmm9", "name": "Avissawella" }
    },
    "defaultLocation": "Colombo Fort",
    "deliveryFee": 350,
    "estimatedDelivery": { "earliest": "2026-08-30", "latest": "2026-09-03" },
    "codAvailable": true,
    "isImported": false,
    "importCountry": null
  },
  "availability": true,
  "currency": "LKR",
  "publishedAt": "2025-03-01T10:00:00.000Z",
  "updatedAt": "2025-04-10T14:30:00.000Z",

  "singleDetails": null,
  "variableDetails": { ... },
  "wholesaleSingleDetails": null,
  "wholesaleVariableDetails": null
}
```

**Video fields — all product types:**

| Field | Values | Description |
|---|---|---|
| `videoType` | `"YOUTUBE"` \| `"UPLOAD"` \| `null` | How to render the video |
| `videoUrl` | string \| `null` | Resolved URL — YouTube link (`YOUTUBE`) or S3 URL (`UPLOAD`) |

Render guide:
- `videoType: "YOUTUBE"` → embed as `<iframe>` using the YouTube URL
- `videoType: "UPLOAD"` → play with `<video src="videoUrl">`
- `videoType: null` → no video; hide the player

**`returnPolicy` — return tag & conditions (driven by the product's L3 category):**

One condition code (`C1`–`C8`) is stored per L3 category; the tag and text are derived from it. `tag.type: "A"` → show "This Item Cannot Be Returned"; `"B"` → show "14 Days Return Window".

| Field | Values | Description |
|---|---|---|
| `conditionCode` | `C1`–`C8` | Category's return condition code (defaults to `C1` if unset) |
| `returnable` | boolean | `true` = Tag B (returnable category); `false` = Tag A (non-returnable) |
| `tag.type` | `"A"` \| `"B"` | Drives which product-page tag to render |
| `tag.title` / `tag.description` | string | Tag heading + sub-text |
| `conditionText` | string | The condition-code definition (e.g. C2 = unworn with tags) |
| `returnWindowDays` | number | Fixed `14` |
| `validReturnReasons` | string[] | Tag B → full list (+ fashion sizing); Tag A → exception reasons only; `C7` → empty |
| `exceptionNote` | string \| `null` | Extra note for non-returnable categories; `null` when returnable |

> The Return Item button in order history stays visible for **all** categories (Portal policy). This block only controls the **product-page tag**.

**`delivery` — delivery estimate (inline):**

| Field | Description |
|---|---|
| `deliverTo` | Logged-in buyer's **full default address** (same shape as the address-list response — all fields + `country`/`province`/`district`/`city`), or `null` for guests / no saved address |
| `defaultLocation` | Fallback label shown when `deliverTo` is `null` (frontend shows a "Change" affordance) |
| `deliveryFee` | Weight-based fee (same formula as checkout); an estimate finalised at checkout |
| `estimatedDelivery` | `{ earliest, latest }` — business-day date range |
| `codAvailable` | `true` when the price a buyer could pay ≤ `COD_MAX_VALUE`. For **variable** products it uses the **highest** enabled-variant price (effective offer price when active), so `true` means COD holds for every variant. Single = its effective price; wholesale = unit price. Re-validated against the real total at checkout. |
| `isImported` / `importCountry` | Mirrors the `shipping` import fields |

Full reference: [PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md](PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md).

---

### 2a. `singleDetails` — `productType: "SINGLE"`

```json
"singleDetails": {
  "price": 1499.99,
  "hasOfferPrice": true,
  "offerPrice": 1399.99,
  "offerValidFrom": "2024-03-01T00:00:00.000Z",
  "offerValidTo": "2024-03-31T23:59:59.000Z",
  "discountPercentage": 7,
  "stock": 25,
  "hasPurchaseLimit": false,
  "purchaseLimit": null,
  "hasSellerSku": true,
  "sellerSku": "APL-IP15PM-256",
  "packageWeight": 0.5,
  "packageLength": 16.0,
  "packageWidth": 8.0,
  "packageHeight": 4.0,
  "volumetricWeight": 0.256
}
```

---

### 2b. `variableDetails` — `productType: "VARIABLE"`

```json
"variableDetails": {
  "changeTitleWithVariant": true,
  "priceRange": { "min": 1200, "max": 1800 },
  "offerPriceRange": { "min": 990, "max": 1500 },
  "totalStock": 85,
  "totalVariants": 6,
  "enabledVariants": 5,
  "variantLevels": [
    {
      "id": "lvl_1",
      "name": "Color",
      "sortOrder": 0,
      "hasImages": true,
      "options": [
        {
          "id": "opt_1",
          "name": "Red",
          "sortOrder": 0,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../red.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../red-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ],
          "videoType": "UPLOAD",
          "videoUrl": "https://s3.amazonaws.com/.../red-video.mp4"
        }
      ]
    },
    {
      "id": "lvl_2",
      "name": "Size",
      "sortOrder": 1,
      "hasImages": false,
      "options": [
        { "id": "opt_3", "name": "S", "sortOrder": 0, "images": [], "videoType": null, "videoUrl": null },
        { "id": "opt_4", "name": "M", "sortOrder": 1, "images": [], "videoType": null, "videoUrl": null }
      ]
    }
  ],
  "variants": [
    {
      "id": "var_1",
      "variantName": "Red, S",
      "variantSlug": "red-s",
      "customTitle": "Men's Classic T-Shirt, Red, S",
      "level1Option": { "id": "opt_1", "name": "Red" },
      "level2Option": { "id": "opt_3", "name": "S" },
      "level3Option": null,
      "price": 1200,
      "offerPrice": 990,
      "discountPercentage": 17,
      "stock": 20,
      "isEnabled": true,
      "purchaseLimit": null,
      "sellerSku": "TS-RED-S-001",
      "packageWeight": 0.3,
      "packageLength": 30,
      "packageWidth": 25,
      "packageHeight": 5,
      "volumetricWeight": 0.09,
      "hasCustomInfo": false,
      "customHighlights": null,
      "customSpecifications": null,
      "customOverview": null,
      "customWhatInBox": null,
      "customFreeItems": null,
      "customWarranty": null
    }
  ]
}
```

**`changeTitleWithVariant` behaviour:**

| `changeTitleWithVariant` | `customTitle` | Display title to use |
|---|---|---|
| `false` | `null` | Product-level `title` |
| `true` | `"T-Shirt, Red, S"` | `customTitle` (auto-generated: base title + options) |
| either | `"Special Red Shirt"` | `customTitle` (seller-provided override) |

**Per-option video (`variantLevels[].options[].videoType` / `.videoUrl`):**

Each option within a variant level can have its own video (e.g. a colour swatch video). The same `videoType` / `videoUrl` rules apply as at the product level:
- `"YOUTUBE"` → embed as `<iframe>`
- `"UPLOAD"` → play as `<video>`
- `null` → no video for this option

Only options inside a level with `hasImages: true` are expected to carry video/image data. Options in levels with `hasImages: false` will always have `videoType: null`.

**Custom variant content (`hasCustomInfo`):**

When `hasCustomInfo: true`, the variant's `custom*` fields override the product-level content for that variant. When `false`, all `custom*` fields are `null` and the product-level fields apply.

| `hasCustomInfo` | Content source |
|---|---|
| `false` | Product-level `highlights`, `specifications`, `overview`, `whatInBox`, `freeItems`, `warranty` |
| `true` | Variant's `customHighlights`, `customSpecifications`, `customOverview`, `customWhatInBox`, `customFreeItems`, `customWarranty` |

> `hasCustomInfo` is set to `true` when the seller provides any custom content field (`customTitle`, `customHighlights`, `customSpecifications`, `customOverview`, `customWhatInBox`, `customFreeItems`, or `customWarrantyType`) for that variant during product creation.
>
> Note: auto-generated `customTitle` from `changeTitleWithVariant=true` does **not** set `hasCustomInfo=true`.

---

### 2c. `wholesaleSingleDetails` — `productType: "WHOLESALE_SINGLE"`

```json
"wholesaleSingleDetails": {
  "discountType": "FIXED_PRICE",
  "priceTiers": [
    { "minQuantity": 10, "unitPrice": 850.00 },
    { "minQuantity": 50, "unitPrice": 800.00 },
    { "minQuantity": 100, "unitPrice": 750.00 }
  ],
  "minimumOrderQuantity": 10,
  "stock": 2000,
  "hasSellerSku": true,
  "sellerSku": "APL-IP15-BULK",
  "packageWeight": 0.5,
  "packageLength": 16.0,
  "packageWidth": 8.0,
  "packageHeight": 4.0,
  "volumetricWeight": 0.256
}
```

#### `priceTiers` Structure by `discountType`

| `discountType` | Tier fields |
|---|---|
| `FIXED_PRICE` | `minQuantity`, `unitPrice` |
| `DISCOUNT_AMOUNT` | `minQuantity`, `unitPrice`, `discountAmount`, `finalUnitPrice` |
| `DISCOUNT_PERCENTAGE` | `minQuantity`, `unitPrice`, `discountPercentage`, `finalUnitPrice` |
| `CARTON_FIXED_PRICE` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `unitPrice` |
| `CARTON_DISCOUNT_AMOUNT` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountAmount`, `unitPrice`, `finalCartonPrice` |
| `CARTON_DISCOUNT_PERCENTAGE` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountPercentage`, `unitPrice`, `finalCartonPrice` |

> For `DISCOUNT_*` types, use `finalUnitPrice` as the buyer-facing price. For `CARTON_*` types, use `unitPrice` (per-unit cost derived from carton price).

---

### 2d. `wholesaleVariableDetails` — `productType: "WHOLESALE_VARIABLE"`

```json
"wholesaleVariableDetails": {
  "discountType": "CARTON_FIXED_PRICE",
  "priceTiers": [
    { "minCartons": 1, "cartonPrice": 4800.00, "unitsPerCarton": 6, "unitPrice": 800.00 },
    { "minCartons": 5, "cartonPrice": 4500.00, "unitsPerCarton": 6, "unitPrice": 750.00 }
  ],
  "minimumOrderQuantity": 6,
  "variantLevels": [
    {
      "id": "lvl_1",
      "name": "Color",
      "sortOrder": 0,
      "hasImages": true,
      "options": [
        {
          "id": "opt_1",
          "name": "Black",
          "sortOrder": 0,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../black.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../black-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ],
          "videoType": null,
          "videoUrl": null
        }
      ]
    }
  ],
  "variants": [
    {
      "id": "var_1",
      "variantName": "Black",
      "variantSlug": "black",
      "level1Option": { "id": "opt_1", "name": "Black" },
      "level2Option": null,
      "level3Option": null,
      "availability": true,
      "stock": 600,
      "hasSellerSku": true,
      "sellerSku": "APL-IP15-BLK-BULK",
      "packageWeight": 0.5,
      "packageLength": 16.0,
      "packageWidth": 8.0,
      "packageHeight": 4.0,
      "volumetricWeight": 0.256
    }
  ],
  "totalVariants": 3,
  "totalStock": 1800
}
```

> **Pricing is shared.** All variants use the same `priceTiers`. Variants only differ by `availability`, `stock`, and package logistics — there are no per-variant price fields.

---

## 5. Quick-Add Popup

### `GET /marketplace/products/:id/quick-add`

Lightweight endpoint for the add-to-cart popup on the home/listing page. Returns only what the variant selector and cart need — no specs, overview, warranty, seller info, or shipping data.

**Only available for `VARIABLE` and `WHOLESALE_VARIABLE` products.** Returns `400` for any other type.

`:id` accepts either the public `productId` or the internal CUID.

#### Response — `productType: "VARIABLE"`

```json
{
  "id": "clxyz123",
  "productId": "VAR-LK-A1B2C3D",
  "productType": "VARIABLE",
  "title": "Men's Classic T-Shirt",
  "changeTitleWithVariant": true,
  "currency": "LKR",
  "images": [
    {
      "url": "https://s3.amazonaws.com/.../product-main.jpg",
      "thumbnailUrl": "https://s3.amazonaws.com/.../product-main-thumb.jpg",
      "isPrimary": true,
      "sortOrder": 0
    }
  ],
  "hasSizeGuide": true,
  "sizeGuideImageUrl": "https://s3.amazonaws.com/.../size-guide.jpg",
  "variantLevels": [
    {
      "id": "lvl_1",
      "name": "Color",
      "sortOrder": 0,
      "hasImages": true,
      "options": [
        {
          "id": "opt_red",
          "name": "Red",
          "sortOrder": 0,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../red.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../red-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ]
        },
        {
          "id": "opt_blue",
          "name": "Blue",
          "sortOrder": 1,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../blue.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../blue-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ]
        }
      ]
    },
    {
      "id": "lvl_2",
      "name": "Size",
      "sortOrder": 1,
      "hasImages": false,
      "options": [
        { "id": "opt_s", "name": "S", "sortOrder": 0, "images": [] },
        { "id": "opt_m", "name": "M", "sortOrder": 1, "images": [] },
        { "id": "opt_l", "name": "L", "sortOrder": 2, "images": [] }
      ]
    }
  ],
  "variants": [
    {
      "id": "var_red_s",
      "variantName": "Red, S",
      "customTitle": "Men's Classic T-Shirt, Red, S",
      "level1Option": { "id": "opt_red", "name": "Red" },
      "level2Option": { "id": "opt_s", "name": "S" },
      "level3Option": null,
      "price": 1200,
      "offerPrice": 990,
      "discountPercentage": 17,
      "stock": 20,
      "isEnabled": true,
      "purchaseLimit": null
    },
    {
      "id": "var_red_m",
      "variantName": "Red, M",
      "customTitle": "Men's Classic T-Shirt, Red, M",
      "level1Option": { "id": "opt_red", "name": "Red" },
      "level2Option": { "id": "opt_m", "name": "M" },
      "level3Option": null,
      "price": 1200,
      "offerPrice": 990,
      "discountPercentage": 17,
      "stock": 15,
      "isEnabled": true,
      "purchaseLimit": 5
    },
    {
      "id": "var_blue_l",
      "variantName": "Blue, L",
      "customTitle": "Men's Classic T-Shirt, Blue, L",
      "level1Option": { "id": "opt_blue", "name": "Blue" },
      "level2Option": { "id": "opt_l", "name": "L" },
      "level3Option": null,
      "price": 1800,
      "offerPrice": null,
      "discountPercentage": null,
      "stock": 0,
      "isEnabled": false,
      "purchaseLimit": null
    }
  ]
}
```

**Field notes:**
- `images` — product-level images. Only populated when **no** variant level has `hasImages: true`. When a level has `hasImages: true`, use the images on each option instead.
- `changeTitleWithVariant` — when `true`, show `customTitle` as the variant's display title; when `false`, `customTitle` is `null` and the base `title` applies.
- `hasSizeGuide` — `true` when the seller uploaded a size guide. Use this to show/hide the size guide button in the popup.
- `sizeGuideImageUrl` — S3 URL of the size guide image. `null` when `hasSizeGuide` is `false`.
- `variants[].isEnabled: false` — variant is unavailable (out of stock or disabled by seller). Show as greyed-out in the selector.
- `variants[].purchaseLimit` — max quantity per order for that variant. `null` means no limit.

---

#### Response — `productType: "WHOLESALE_VARIABLE"`

```json
{
  "id": "clxyz456",
  "productId": "WVAR-LK-X9Y8Z7",
  "productType": "WHOLESALE_VARIABLE",
  "title": "Bulk Cotton T-Shirts",
  "currency": "LKR",
  "discountType": "FIXED_PRICE",
  "priceTiers": [
    { "minQuantity": 10, "unitPrice": 950 },
    { "minQuantity": 50, "unitPrice": 850 },
    { "minQuantity": 100, "unitPrice": 750 }
  ],
  "minimumOrderQuantity": 10,
  "hasSizeGuide": true,
  "sizeGuideImageUrl": "https://s3.amazonaws.com/.../size-guide.jpg",
  "images": [],
  "variantLevels": [
    {
      "id": "lvl_1",
      "name": "Color",
      "sortOrder": 0,
      "hasImages": true,
      "options": [
        {
          "id": "opt_white",
          "name": "White",
          "sortOrder": 0,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../white.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../white-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ]
        },
        {
          "id": "opt_black",
          "name": "Black",
          "sortOrder": 1,
          "images": [
            {
              "url": "https://s3.amazonaws.com/.../black.jpg",
              "thumbnailUrl": "https://s3.amazonaws.com/.../black-thumb.jpg",
              "isPrimary": true,
              "sortOrder": 0
            }
          ]
        }
      ]
    },
    {
      "id": "lvl_2",
      "name": "Size",
      "sortOrder": 1,
      "hasImages": false,
      "options": [
        { "id": "opt_s", "name": "S", "sortOrder": 0, "images": [] },
        { "id": "opt_m", "name": "M", "sortOrder": 1, "images": [] },
        { "id": "opt_l", "name": "L", "sortOrder": 2, "images": [] }
      ]
    }
  ],
  "variants": [
    {
      "id": "var_white_s",
      "variantName": "White, S",
      "level1Option": { "id": "opt_white", "name": "White" },
      "level2Option": { "id": "opt_s", "name": "S" },
      "level3Option": null,
      "availability": true,
      "stock": 500
    },
    {
      "id": "var_white_m",
      "variantName": "White, M",
      "level1Option": { "id": "opt_white", "name": "White" },
      "level2Option": { "id": "opt_m", "name": "M" },
      "level3Option": null,
      "availability": true,
      "stock": 300
    },
    {
      "id": "var_black_s",
      "variantName": "Black, S",
      "level1Option": { "id": "opt_black", "name": "Black" },
      "level2Option": { "id": "opt_s", "name": "S" },
      "level3Option": null,
      "availability": false,
      "stock": 0
    }
  ]
}
```

**Field notes:**
- `priceTiers` — shared across all variants. See the `priceTiers` structure table in section 2c.
- `minimumOrderQuantity` — minimum units the buyer must order (derived from first tier).
- `variants[].availability` — seller-controlled toggle. `false` means the variant cannot be ordered even if `stock > 0`.
- No per-variant pricing — all variants share the product-level `priceTiers`.

#### Status Codes
- `200` — Success
- `400` — Product type is not `VARIABLE` or `WHOLESALE_VARIABLE`
- `404` — Product not found or not approved

---

## 6. Related Products

### `GET /marketplace/products/:id/youmightalsolike`

Returns up to 12 approved products that share the same category or brand as the given product.

`:id` accepts either `productId` or internal CUID.

#### Response

```json
{
  "productId": "VAR-LK-A1B2C3D",
  "related": [
    {
      "id": "clxyz456",
      "productId": "PR-LK-EC-0000002",
      "productType": "SINGLE",
      "title": "iPhone 15 Pro 128GB",
      "slug": "iphone-15-pro-128gb",
      "condition": "NEW",
      "displayPrice": 1199.99,
      "offerPrice": null,
      "currency": "LKR",
      "availability": true,
      "primaryImage": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailImage": "https://s3.amazonaws.com/.../thumb.jpg",
      "category": { "level1": { "..." }, "level2": { "..." }, "level3": { "..." } },
      "brand": { "id": "brand_1", "name": "Apple" },
      "seller": { "id": "seller_1", "storeName": "TechHub Store", "storeId": "PTS-LK-EC-0001" },
      "publishedAt": "2024-01-10T08:00:00.000Z",
      "relationType": "similar"
    }
  ],
  "total": 8
}
```

**`relationType` values:**
- `similar` — same level 3 category
- `brand` — same brand, different category

#### Status Codes
- `200` — Success
- `404` — Product not found

---

## 7. Seller Profile

### `GET /marketplace/sellers/:sellerId`

Returns store profile and product counts.

`:sellerId` accepts either the `SellerAccount` CUID or the `Store.storeId` (e.g. `PTS-LK-EC-0001`).

#### Response

```json
{
  "id": "clseller123",
  "partnerId": "PP-LK-EC-0001",
  "storeName": "TechHub Store",
  "storeId": "PTS-LK-EC-0001",
  "description": "Your trusted electronics partner",
  "logo": "https://s3.amazonaws.com/.../logo.jpg",
  "banner": "https://s3.amazonaws.com/.../banner.jpg",
  "isHolidayMode": false,
  "holidayModeEndDate": null,
  "totalProducts": 180,
  "approvedProducts": 142,
  "joinedAt": "2023-06-15T00:00:00.000Z"
}
```

#### Status Codes
- `200` — Success
- `404` — Seller not found

---

## 8. Seller Products

### `GET /marketplace/sellers/:sellerId/products`

Returns a paginated list of a seller's approved, available products.

`:sellerId` accepts either the `SellerAccount` CUID or the `Store.storeId`.

#### Query Parameters

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `search` | string | No | — | Filter by title, brand, or keywords |
| `page` | number | No | `1` | 1-based page number |
| `limit` | number | No | `20` | Items per page |

#### Response

```json
{
  "seller": {
    "id": "clseller123",
    "partnerId": "PP-LK-EC-0001",
    "storeName": "TechHub Store",
    "storeId": "PTS-LK-EC-0001",
    "description": "Your trusted electronics partner",
    "logo": "https://s3.amazonaws.com/.../logo.jpg",
    "banner": "https://s3.amazonaws.com/.../banner.jpg",
    "isHolidayMode": false,
    "holidayModeEndDate": null,
    "totalProducts": 180,
    "approvedProducts": 142,
    "joinedAt": "2023-06-15T00:00:00.000Z"
  },
  "products": [
    {
      "id": "clxyz123",
      "productId": "VAR-LK-A1B2C3D",
      "productType": "VARIABLE",
      "title": "Samsung Galaxy S24 Ultra",
      "slug": "samsung-galaxy-s24-ultra",
      "condition": "NEW",
      "displayPrice": 1999.99,
      "offerPrice": null,
      "currency": "LKR",
      "availability": true,
      "primaryImage": "https://s3.amazonaws.com/.../image.jpg",
      "thumbnailImage": "https://s3.amazonaws.com/.../thumb.jpg",
      "publishedAt": "2024-02-01T09:00:00.000Z"
    }
  ],
  "pagination": {
    "total": 142,
    "page": 1,
    "limit": 20,
    "totalPages": 8,
    "hasNext": true,
    "hasPrev": false
  }
}
```

#### Status Codes
- `200` — Success
- `404` — Seller not found

---

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Quick-add is only available for variable products. This product is SINGLE.",
  "error": "Bad Request"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Product not found: VAR-LK-A1B2C3D",
  "error": "Not Found"
}
```

---

## Notes

- All monetary values are in **LKR** (Sri Lankan Rupees).
- All timestamps are **ISO 8601 UTC**.
- `null` image URLs mean no image has been uploaded.
- The catalog only returns products with `status = APPROVED` and `availability = true`.
- For variable products, use `quick-add` for the popup and `product/:id` for the full detail page — do not use the full detail response to power the popup.
- Wholesale product pricing is never a single price — always read `priceTiers`. Use `finalUnitPrice` (for `DISCOUNT_*` types) or `unitPrice` (for `FIXED_PRICE` / `CARTON_*` types) as the display price per unit.
- For variant title display: if `changeTitleWithVariant=true`, use `customTitle` per variant; otherwise use the product-level `title`.
- **Video rendering**: check `videoType` before rendering. `"YOUTUBE"` → `<iframe>` embed; `"UPLOAD"` → `<video>` tag; `null` → hide the video player. This applies at both the product level and per variant option level.
