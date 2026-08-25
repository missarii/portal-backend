# Marketplace Home Page API Documentation

## Overview

Home page and view-tracking APIs for the buyer-facing storefront. All endpoints live under `/marketplace/home/`. Public endpoints work without authentication. Endpoints marked **JWT Required** need `Authorization: Bearer <token>`.

---

## View Tracking

Every call to `GET /marketplace/products/:id` silently tracks a product view:

| User type | Identifier | Storage |
|-----------|-----------|---------|
| Logged-in | `userId` from JWT | `user_product_views` table |
| Guest | `X-Guest-ID` header | `product_view_sessions` table |

**Deduplication:** `viewCount` on the product increments at most **once per user/device per 24 hours**. Refreshing the page, calling the API multiple times, or opening the same product in multiple tabs does not inflate the count.

**Frontend responsibility:**
- Generate a UUID once on first app load and persist it in `localStorage` as `guestId`.
- Send it as `X-Guest-ID: <uuid>` on every product detail request.
- After login, call `POST /marketplace/home/recently-viewed/sync` to transfer the guest history to the user account.

---

## Product Card Shape

All list endpoints return product cards in this shape:

```json
{
  "id": "<internal_cuid>",
  "productId": "PR-LK-XXXXXXX",
  "productType": "SINGLE | VARIABLE | WHOLESALE_SINGLE | WHOLESALE_VARIABLE",
  "title": "Product Title",
  "slug": "product-title",
  "condition": "NEW | USED | REFURBISHED",
  "displayPrice": 2500.00,
  "offerPrice": 1999.00,
  "currency": "LKR",
  "availability": true,
  "primaryImage": "https://s3.amazonaws.com/...",
  "thumbnailImage": "https://s3.amazonaws.com/...thumb",
  "images": [
    {
      "url": "https://s3.amazonaws.com/.../image-1.jpg",
      "thumbnailUrl": "https://s3.amazonaws.com/.../image-1-thumb.jpg",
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
    "level1": { "id": "...", "name": "Electronics" },
    "level2": { "id": "...", "name": "Mobile Phones" },
    "level3": { "id": "...", "name": "Smartphones" }
  },
  "brand": { "id": "...", "name": "Samsung" },
  "seller": {
    "id": "...",
    "storeName": "TechStore LK",
    "storeId": "PTS-LK-EC-XXXXXXXX"
  },
  "publishedAt": "2026-04-01T10:00:00.000Z"
}
```

**Field notes:**

`displayPrice` — lowest effective per-unit price across all product types.
`offerPrice` — discounted price (`null` if no active offer).
`primaryImage` — URL of the primary image. Derived from `images` (the entry where `isPrimary: true`, or `images[0]` as fallback). Use for the default visible card image.
`thumbnailImage` — thumbnail URL of the primary image. Use for low-resolution placeholders.
`images` — full ordered array of card images (ordered by `sortOrder` ascending). Use this to power the image slider on the card.

**`images` source by product type:**

| Product Type | `images[]` source |
|---|---|
| `SINGLE` | All product-level images ordered by `sortOrder` |
| `VARIABLE` | All images of the image-bearing level's option that belongs to the cheapest enabled variant |
| `WHOLESALE_SINGLE` | All product-level images ordered by `sortOrder` |
| `WHOLESALE_VARIABLE` | All images of the first option of the image-bearing level (by `sortOrder`) |

> If the product has no images at all, `primaryImage` and `thumbnailImage` are `null` and `images` is `[]`.

---

## Endpoints

---

### 1. New Arrivals

**GET** `/marketplace/home/new-arrivals`

Returns approved products published within the last 30 days, newest first. Paginated.

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [ /* product cards */ ],
  "pagination": {
    "total": 38,
    "page": 1,
    "limit": 20,
    "totalPages": 2,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

### 2. Featured Categories

**GET** `/marketplace/home/categories`

Returns **all** active Level-1 (root) categories with the count of approved products in each, ordered by `sortOrder`. No query parameters — all L1 categories are always returned.

**Success Response `200`:**
```json
{
  "data": [
    {
      "id": "...",
      "name": "Electronics",
      "slug": "electronics",
      "iconUrl": "https://...",
      "sortOrder": 1,
      "productCount": 142
    }
  ]
}
```

---

### 3. Top Brands

**GET** `/marketplace/home/brands`

Returns active brands that have at least one approved product, ordered by `sortOrder`.

**Query Parameters:**

| Param | Type | Default | Max |
|-------|------|---------|-----|
| `limit` | integer | `12` | `50` |

**Success Response `200`:**
```json
{
  "data": [
    {
      "id": "...",
      "name": "Samsung",
      "logoUrl": "https://...",
      "productCount": 34
    }
  ]
}
```

---

### 4. Deals & Offers

**GET** `/marketplace/home/deals`

Returns products with an active offer price. Covers:
- **SINGLE** products with `hasOfferPrice: true` and a valid offer window.
- **VARIABLE** products where at least one enabled variant has an active `offerPrice`.

Results are sorted by **discount percentage descending** (highest discount first). Paginated.

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [
    {
      /* product card fields */
      "discountPercentage": 35
    }
  ],
  "pagination": {
    "total": 54,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

### 5. Products by Category

**GET** `/marketplace/home/category/:slug`

Returns approved products for any category level (L1, L2, or L3) identified by its slug. If L1 or L2 is provided, all descendant products are included. Results are paginated and sorted newest first.

**Path Parameters:**

| Param | Description |
|-------|-------------|
| `slug` | Category slug (e.g. `electronics`, `mobile-phones`, `smartphones`) |

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "category": {
    "id": "...",
    "name": "Smartphones",
    "slug": "smartphones",
    "iconUrl": "https://...",
    "level": 3
  },
  "data": [ /* product cards */ ],
  "pagination": {
    "total": 64,
    "page": 1,
    "limit": 20,
    "totalPages": 4,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**Error Responses:**
- `404 Not Found` — slug does not match any category

---

### 6. New Stores

**GET** `/marketplace/home/stores`

Returns seller stores whose store step was approved within the **last 30 days**, sorted by approval date descending (newest first). Only stores with at least one approved product are included.

**Query Parameters:**

| Param | Type | Default | Max |
|-------|------|---------|-----|
| `limit` | integer | `6` | `50` |

**Success Response `200`:**
```json
{
  "data": [
    {
      "id": "<sellerAccount_id>",
      "storeId": "PTS-LK-EC-XXXXXXXX",
      "storeName": "TechStore LK",
      "logo": "https://...",
      "description": "Best electronics in Sri Lanka",
      "productCount": 12,
      "approvedAt": "2026-04-20T09:00:00.000Z",
      "joinedAt": "2026-04-18T07:30:00.000Z"
    }
  ]
}
```

**Notes:**
- `approvedAt` — when the store was approved by admin (use this for "New!" badges or "Joined X days ago" labels).
- `joinedAt` — when the seller account was created.
- Stores with zero approved products are excluded even if approved within the window.

---

### 7. Recently Viewed

**GET** `/marketplace/home/recently-viewed`

**JWT Required.**

Returns the authenticated user's most recently viewed products, freshest first. Products that have since become unavailable or unapproved are automatically filtered out. Paginated.

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title (in-memory, case-insensitive contains) |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [
    {
      /* product card fields */
      "viewedAt": "2026-04-24T08:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 22,
    "page": 1,
    "limit": 20,
    "totalPages": 2,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**Error Responses:**
- `401 Unauthorized` — missing or invalid JWT

---

### 8. Trending

**GET** `/marketplace/home/trending`

Returns approved products sorted by `viewCount` descending — products with the most unique views (deduplicated per user/device per 24 h) appear first. Paginated.

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [
    {
      /* product card fields */
      "viewCount": 1420
    }
  ],
  "pagination": {
    "total": 210,
    "page": 1,
    "limit": 20,
    "totalPages": 11,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

### 9. Wholesale Highlights

**GET** `/marketplace/home/wholesale`

Returns approved `WHOLESALE_SINGLE` and `WHOLESALE_VARIABLE` products, newest first. Use this to populate a B2B / bulk-buying section on the home page. Paginated.

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [ /* product cards */ ],
  "pagination": {
    "total": 45,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

### 10. Top Picks For You

**GET** `/marketplace/home/top-picks`

**Auth:** Optional JWT (`Authorization: Bearer <token>`) + optional `X-Guest-ID` header — same pattern as `GET /marketplace/products/:id`.

Returns personalized product recommendations based on the user's browse history. Products the user has already viewed are excluded from results.

**Personalization logic:**

| User state | History source | Behaviour |
|---|---|---|
| Logged-in | `UserProductView` (last 20 views) | Top 3 categories + top 2 brands from history → approved products not yet viewed, sorted by `viewCount` desc |
| Guest (`X-Guest-ID`) | `ProductViewSession` (last 20 views) | Same as above using guest session rows |
| No history | — | Falls back to trending (`viewCount` desc) |

**Headers (all optional):**
```
Authorization: Bearer <jwt_token>   ← set when logged in
X-Guest-ID: <uuid>                  ← always send (logged in or not)
```

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `search` | string | — | — | Filter by title, brand, or keywords |
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Success Response `200`:**
```json
{
  "data": [ /* product cards */ ],
  "basis": "history",
  "pagination": {
    "total": 30,
    "page": 1,
    "limit": 20,
    "totalPages": 2,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**`basis` values:**

| Value | Meaning | Suggested UI label |
|---|---|---|
| `"history"` | Personalized from browse history | "Top Picks For You" |
| `"trending"` | No history — fell back to most-viewed | "Popular Right Now" |

---

### 11. Batch Product Fetch (Guest Recently Viewed)

**POST** `/marketplace/home/products/batch`

Resolves a list of product IDs stored in the guest's `localStorage` into full product cards. Used to render the "Recently Viewed" section for non-logged-in users. Response preserves the order of the requested IDs.

**Query Parameters:**

| Param | Type | Default | Max | Description |
|-------|------|---------|-----|-------------|
| `page` | integer | `1` | — | Page number |
| `limit` | integer | `20` | `100` | Items per page |

**Request Body:**
```json
{
  "ids": ["<id_or_productId>", "..."]
}
```

| Field | Type | Required | Constraints |
|-------|------|----------|-------------|
| `ids` | string[] | Yes | 1–30 items; each item can be an internal CUID or public `productId` |

**Success Response `200`:**
```json
{
  "data": [ /* product cards in same order as requested ids */ ],
  "pagination": {
    "total": 12,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

Products that are no longer approved or available are silently excluded from the response. `total` reflects the count after exclusions.

---

### 12. Sync Guest View History

**POST** `/marketplace/home/recently-viewed/sync`

**JWT Required.**

Call this immediately after a guest logs in to transfer their locally-stored view history into the user's account. This prevents a double-count: guest views that already incremented `viewCount` are transferred without re-incrementing.

**Headers:**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "guestId": "<uuid_from_localStorage>"
}
```

**Success Response `200`:**
```json
{
  "message": "View history synced successfully"
}
```

---

## View Tracking Detail

### Updated Product Detail Endpoint

**GET** `/marketplace/products/:id`

This existing endpoint now accepts an optional JWT and an optional `X-Guest-ID` header to track views. The product detail response is unchanged.

**Headers (all optional):**
```
Authorization: Bearer <jwt_token>       ← if logged in
X-Guest-ID: <uuid>                      ← always send (logged in or not)
```

**How tracking works:**

```
Request arrives
  ↓
JWT present?
  YES → deduplicate by userId
  NO  → X-Guest-ID present?
          YES → deduplicate by guestId
          NO  → no tracking (no header sent)
  ↓
Last view for this key > 24 hours ago (or never)?
  YES → upsert view record + viewCount++
  NO  → upsert view record only (update viewedAt, skip increment)
  ↓
Product detail response returned (tracking never delays this)
```

### Guest → Login Transition

```
1. Guest views products A, B, C
   → X-Guest-ID: "abc-123" sent on each request
   → viewCount incremented for A, B, C
   → ProductViewSession rows created for guestId "abc-123"

2. Guest logs in as user "user-456"

3. Frontend calls POST /marketplace/home/recently-viewed/sync
   body: { "guestId": "abc-123" }
   → UserProductView rows created for user "user-456" (no viewCount change)

4. GET /marketplace/home/recently-viewed now returns A, B, C for this user
```

---

## New Schema Models

```prisma
model UserProductView {
  id        String   @id @default(cuid())
  userId    String
  productId String
  viewedAt  DateTime @default(now())

  @@unique([userId, productId])  // one row per product per user
  @@index([userId, viewedAt])
}

model ProductViewSession {
  id        String   @id @default(cuid())
  guestId   String   // UUID from X-Guest-ID header
  productId String
  viewedAt  DateTime @default(now())

  @@unique([guestId, productId])  // one row per product per device
  @@index([viewedAt])             // used by nightly cleanup cron
}
```

`Product` model gets a new field:
```prisma
viewCount Int @default(0)  // deduplicated unique views
```

Guest sessions older than 30 days are automatically purged by a nightly cron at 03:00.

---

## File Structure

```
src/marketplace/
  controllers/
    home.controller.ts          ← all /marketplace/home/* endpoints
    offers.controller.ts        ← /marketplace/offers/* endpoints
  services/
    marketplace.service.ts      ← existing catalog + detail endpoints
    home.service.ts             ← all home section queries
    offers.service.ts           ← shop-by-budget + shop-by-discount
    view-tracking.service.ts    ← view dedup + sync + nightly cleanup
  helpers/
    product.helpers.ts          ← shared PRODUCT_LIST_INCLUDE + mapping fns
  dto/
    home.dto.ts                 ← HomeLimitQueryDto, BatchProductsDto, SyncGuestViewsDto
    offers.dto.ts               ← ShopByBudgetQueryDto, ShopByDiscountQueryDto
  marketplace.controller.ts     ← updated: optional JWT on product detail
  marketplace.module.ts         ← updated: registers all new providers
src/auth/guards/
  optional-jwt-auth.guard.ts    ← does not throw on missing token
```

---

## Offers Endpoints

### Shop By Budget

**GET** `/marketplace/offers/shop-by-budget`

Returns approved products whose effective price falls within the given range. Sorted by price **ascending**.

**Retail products** (`SINGLE`, `VARIABLE`) are filtered at the DB level. **Wholesale products** are filtered in memory — a product qualifies if **any one of its price tiers'** effective per-unit price (`finalUnitPrice ?? unitPrice`) falls within the range.

**Query Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `search` | string | No | Full-text search on title, brand name, and search keywords |
| `minPrice` | number | No | Minimum price (inclusive). Omit for no lower bound. |
| `maxPrice` | number | No | Maximum price (inclusive). Omit for no upper bound. |
| `page` | integer | No | Page number (default `1`) |
| `limit` | integer | No | Items per page (default `20`, max `100`) |

**Frontend preset examples:**

| UI label | Query |
|---|---|
| Under Rs 499 | `?maxPrice=499` |
| Under Rs 999 | `?maxPrice=999` |
| Under Rs 1999 | `?maxPrice=1999` |
| Under Rs 4999 | `?maxPrice=4999` |
| Under Rs 999 + search | `?maxPrice=999&search=samsung` |

**Success Response `200`:**
```json
{
  "data": [ /* product cards */ ],
  "pagination": {
    "total": 84,
    "page": 1,
    "limit": 20,
    "totalPages": 5,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

### Shop By Discount

**GET** `/marketplace/offers/shop-by-discount`

Returns approved products whose discount percentage falls within the given range (`from` to `to`). Sorted by highest discount **descending**. Omit `to` for open-ended ranges ("Save Over X%").

**Retail** (`SINGLE`, `VARIABLE`): filtered at DB level using the stored `discountPercentage` on active offers.

**Wholesale** (`WHOLESALE_SINGLE`, `WHOLESALE_VARIABLE`): only products with discount-based types qualify (`DISCOUNT_AMOUNT`, `DISCOUNT_PERCENTAGE`, `CARTON_DISCOUNT_AMOUNT`, `CARTON_DISCOUNT_PERCENTAGE`). `FIXED_PRICE` and `CARTON_FIXED_PRICE` are excluded. A product qualifies if any one tier's calculated discount % falls in range:

| Discount Type | Calculation |
|---|---|
| `DISCOUNT_PERCENTAGE` / `CARTON_DISCOUNT_PERCENTAGE` | `tier.discountPercentage` (stored directly) |
| `DISCOUNT_AMOUNT` | `round((discountAmount / unitPrice) × 100)` |
| `CARTON_DISCOUNT_AMOUNT` | `round((discountAmount / cartonPrice) × 100)` |

**Query Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `search` | string | No | Full-text search on title, brand name, and search keywords |
| `from` | number | No | Min discount % (default `0`) |
| `to` | number | No | Max discount % (inclusive). Omit for open-ended "Save Over X%". |
| `page` | integer | No | Page number (default `1`) |
| `limit` | integer | No | Items per page (default `20`, max `100`) |

**Frontend preset examples:**

| UI label | Query |
|---|---|
| Save Up To 10% | `?from=0&to=10` |
| Save Up To 20% | `?from=0&to=20` |
| Save Up To 30% | `?from=0&to=30` |
| Save Over 50% | `?from=50` |
| Save Over 50% + search | `?from=50&search=nike` |

**Success Response `200`:**
```json
{
  "data": [
    {
      /* product card fields */
      "discountPercentage": 35
    }
  ],
  "pagination": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "totalPages": 3,
    "hasNext": true,
    "hasPrev": false
  }
}
```

**Status Codes:**
- `200` — Success
- `400` — Invalid query parameters
