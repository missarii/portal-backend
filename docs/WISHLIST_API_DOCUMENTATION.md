# Wishlist API Documentation

Base URL: `http://localhost:3000`  
Auth: All wishlist endpoints require a valid buyer JWT (`Authorization: Bearer <token>`).

---

## Overview

- One wishlist per user (auto-created on first add).
- Saved at **product level** — no variant specificity.
- Auth-only — no guest wishlist support.
- `isWishlisted` is a computed boolean on **all marketplace product responses** (list + detail). It is `false` for unauthenticated requests and reflects the requesting user's wishlist state for authenticated requests.
- Wishlist product IDs and counts are cached in **Redis** (SET per user) for fast reads across API replicas. Cache is invalidated on add/remove and account deletion.

---

## Endpoints

### 1. Get Wishlist

**`GET /wishlist`**

Returns the user's paginated wishlist with optional search and date filter.

**Auth:** Required

**Query Parameters:**

| Parameter | Type   | Required | Description |
|-----------|--------|----------|-------------|
| `q`       | string | No       | Search by product title (case-insensitive, within wishlist only) |
| `filter`  | enum   | No       | `ALL` (default) \| `LAST_1_MONTH` \| `LAST_3_MONTH` \| `LAST_6_MONTH` |
| `year`    | number | No       | Filter by year (e.g. `2025`). Overrides `filter` when provided. |
| `page`    | number | No       | Page number, default `1` |
| `limit`   | number | No       | Items per page, default `20`, max `100` |

**Filter Logic:**

| filter / year         | Condition on `addedAt`                     |
|-----------------------|--------------------------------------------|
| `ALL` (default)       | No filter                                  |
| `LAST_1_MONTH`        | Added in the last 30 days                  |
| `LAST_3_MONTH`        | Added in the last 3 months                 |
| `LAST_6_MONTH`        | Added in the last 6 months                 |
| `year=2025`           | Between `2025-01-01` and `2025-12-31`      |

**Response `200`:**

```json
{
  "items": [
    {
      "wishlistItemId": "clxyz123",
      "addedAt": "2026-05-10T08:23:11.000Z",
      "product": {
        "id": "clprod456",
        "productId": "PROD-LK-1234567",
        "productType": "SINGLE",
        "title": "Samsung S25 Ultra Titanium Grey 12GB RAM",
        "slug": "samsung-s25-ultra-titanium-grey",
        "condition": "NEW",
        "displayPrice": 999999,
        "offerPrice": 100,
        "currency": "LKR",
        "availability": true,
        "primaryImage": "https://...",
        "thumbnailImage": "https://...",
        "images": [...],
        "category": { "level1": {...}, "level2": {...}, "level3": {...} },
        "brand": { "id": "...", "name": "Samsung" },
        "seller": { "id": "...", "storeName": "...", ... },
        "publishedAt": "2026-01-15T00:00:00.000Z",
        "stock": 42,
        "hasPurchaseLimit": true,
        "purchaseLimit": 2,
        "minimumOrderQuantity": null,
        "isWishlisted": true
      }
    }
  ],
  "pagination": {
    "total": 7,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

**Stock & Limit Fields — Per Product Type:**

| Field | `SINGLE` | `VARIABLE` | `WHOLESALE_SINGLE` | `WHOLESALE_VARIABLE` |
|-------|----------|------------|--------------------|----------------------|
| `stock` | total stock | `null` | total stock | `null` |
| `hasPurchaseLimit` | `true`/`false` | `null` | `null` | `null` |
| `purchaseLimit` | value or `null` | `null` | `null` | `null` |
| `minimumOrderQuantity` | `null` | `null` | MOQ value | MOQ value |

> `null` for `VARIABLE` and `WHOLESALE_VARIABLE` because stock and limits are **per-variant** — only known after the user selects options in the quick-add popup.

**Notes:**
- Items are sorted by `addedAt` descending (most recently added first).
- `isWishlisted` is always `true` for items in the wishlist response.
- Products that have been unpublished remain in the wishlist but are excluded from results (only `APPROVED` + `availability: true` products are returned).
- `purchaseLimit` is only non-null when `hasPurchaseLimit` is `true`.

---

### 2. Get Wishlist Count

**`GET /wishlist/count`**

Returns the count of **active** wishlist items (products that are `APPROVED` and `availability: true`). Used for the badge on the wishlist icon. Matches exactly what `GET /wishlist` returns — deactivated products are excluded from both.

**Auth:** Required

**Response `200`:**

```json
{
  "count": 7
}
```

---

### 3. Check If Product Is Wishlisted

**`GET /wishlist/check/:productId`**

Check whether a specific product is in the user's wishlist. Useful for the product detail page to set the initial heart icon state.

**Auth:** Required

**Path Params:**

| Param       | Description |
|-------------|-------------|
| `productId` | Internal UUID or formatted ID (e.g. `PROD-LK-1234567`) |

**Response `200`:**

```json
{
  "isWishlisted": true
}
```

---

### 4. Add Item to Wishlist

**`POST /wishlist/items`**

Adds a product to the wishlist. Auto-creates the wishlist row if this is the user's first item.

**Auth:** Required

**Request Body:**

```json
{
  "productId": "clprod456"
}
```

`productId` accepts either the internal UUID or the formatted product ID (e.g. `PROD-LK-1234567`).

**Response `201`:**

```json
{
  "wishlistItemId": "clxyz123",
  "productId": "clprod456",
  "addedAt": "2026-06-05T10:30:00.000Z"
}
```

**Error Responses:**

| Status | Condition |
|--------|-----------|
| `400`  | Wishlist limit reached (default max 500 items) |
| `404`  | Product not found or not published |
| `409`  | Product already in wishlist |

---

### 5. Remove Item from Wishlist

**`DELETE /wishlist/items/:productId`**

Removes a product from the wishlist.

**Auth:** Required

**Path Params:**

| Param       | Description |
|-------------|-------------|
| `productId` | Internal UUID or formatted ID (e.g. `PROD-LK-1234567`) |

**Response `200`:**

```json
{
  "message": "Removed from wishlist"
}
```

**Error Responses:**

| Status | Condition |
|--------|-----------|
| `404`  | Product not in wishlist |

---

## isWishlisted on Marketplace Responses

`isWishlisted` is automatically included in product responses from these endpoints:

| Endpoint | How it works |
|----------|-------------|
| `GET /marketplace/products` | Batch check — all product IDs fetched in one query, then tagged |
| `GET /marketplace/products/:id` | Redis `SISMEMBER` when cache warm, else batch load |

For **authenticated** requests: reflects whether the product is in the requesting user's wishlist.  
For **unauthenticated** requests (guests): always `false`.

**Example product list item:**

```json
{
  "id": "clprod456",
  "productId": "PROD-LK-1234567",
  "title": "Samsung S25 Ultra",
  "displayPrice": 999999,
  "offerPrice": 100,
  "isWishlisted": true,
  ...
}
```

**Example product detail:**

```json
{
  "id": "clprod456",
  "productId": "PROD-LK-1234567",
  "title": "Samsung S25 Ultra",
  "isWishlisted": false,
  "singleDetails": { ... },
  ...
}
```

---

## Redis Cache

Wishlist reads use a cache-aside pattern with Redis SETs (shared across API replicas).

| Redis key | Type | Purpose |
|-----------|------|---------|
| `wishlist:ids:{userId}` | SET | Product UUIDs in user's wishlist |

**Operations:** `SMEMBERS` (batch ids), `SISMEMBER` (single check), `SCARD` (badge count), `DEL` (invalidate on write).

**Environment variables:**

```env
REDIS_URL=redis://localhost:6379
WISHLIST_CACHE_ENABLED=true
WISHLIST_CACHE_TTL_SEC=600
WISHLIST_CACHE_KEY_PREFIX=wishlist
WISHLIST_CACHE_REDIS_REQUIRED=false
WISHLIST_MAX_ITEMS=500
```

Set `WISHLIST_CACHE_ENABLED=false` to bypass Redis and read directly from PostgreSQL.

**Paginated `GET /wishlist`:** product rows still come from PostgreSQL (with a lighter include). Unfiltered list totals use Redis `SCARD` when cache is warm instead of a separate `COUNT` query.

---

## Database Schema

```
Wishlist
  id         String   (cuid, PK)
  userId     String   (unique FK → User, cascade delete)
  createdAt  DateTime

WishlistItem
  id         String   (cuid, PK)
  wishlistId String   (FK → Wishlist, cascade delete)
  productId  String   (FK → Product, cascade delete)
  addedAt    DateTime (default: now)

  @@unique([wishlistId, productId])   -- prevents duplicates
```

---

## Frontend Integration Guide

### Heart icon toggle on product cards

```
User taps empty heart:
  → POST /wishlist/items { productId }
  → On 201: flip heart to filled, increment badge

User taps filled heart:
  → DELETE /wishlist/items/:productId
  → On 200: flip heart to empty, decrement badge

User taps filled heart from wishlist page:
  → DELETE /wishlist/items/:productId
  → On 200: remove item from list, update total count
```

### Initial state on page load

```
Product listing page (GET /marketplace/products):
  → Each item has isWishlisted in the response
  → No separate request needed

Product detail page (GET /marketplace/products/:id):
  → isWishlisted in the response
  → No separate request needed

Wishlist badge:
  → GET /wishlist/count on app launch / auth state change
```

### Date filter chips

The filter chips map to query params as follows:

| UI Chip       | Query Param              |
|---------------|--------------------------|
| All           | `?filter=ALL`            |
| Last 1 Month  | `?filter=LAST_1_MONTH`   |
| Last 3 Month  | `?filter=LAST_3_MONTH`   |
| Last 6 Month  | `?filter=LAST_6_MONTH`   |
| 2025          | `?year=2025`             |
| 2024          | `?year=2024`             |

### Add to Cart from Wishlist

Use the existing cart API directly — no special endpoint needed:

```
POST /cart/items
{
  "productId": "<productId>",
  "quantity": 1
}
```

The item stays in the wishlist after adding to cart.
