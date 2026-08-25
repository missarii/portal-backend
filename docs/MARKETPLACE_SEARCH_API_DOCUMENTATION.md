# Marketplace Search API Documentation

Base URL: `http://localhost:3000`

---

## Overview

The search system consists of three interconnected parts:

| Feature | Endpoint | Notes |
|---|---|---|
| Product search | `GET /marketplace/products` | Main catalog with typo-tolerant two-pass search |
| Search suggestions | `GET /marketplace/search/suggestions` | Live suggestions, history, trending |
| Auto-record | Built into `GET /marketplace/products` | Fires when `search` param is present |
| Clear all history | `DELETE /marketplace/search/history` | Removes all history for user/guest |
| Clear one term | `DELETE /marketplace/search/history/:term` | Removes one specific term from history |

---

## 1. Product Search (Main Catalog)

### `GET /marketplace/products`

Searches and filters all approved marketplace products. Supports typo-tolerant two-pass search via PostgreSQL `pg_trgm`.

**Auth:** Optional JWT (Bearer token). Also accepts `X-Guest-ID` header.

**Query Parameters**

| Param | Type | Description |
|---|---|---|
| `search` | string | Search keyword (title, brand, keywords). Typo-tolerant fallback on zero results. |
| `categoryId` | string | Filter by category (L1/L2 expands to all children, L3 exact match). |
| `brandIds` | string | Comma-separated brand IDs. |
| `sellerId` | string | Filter by seller ID. |
| `minPrice` | number | Minimum display price. |
| `maxPrice` | number | Maximum display price. |
| `sortBy` | string | `relevance` (default when `search` present) \| `newest` (default when no `search`) \| `popular` \| `price_asc` \| `price_desc` |
| `page` | number | Page number (default: 1). |
| `limit` | number | Items per page (default: 20, max: 100). |

**Sort behaviour**

| `sortBy` | When used | How it works |
|---|---|---|
| `relevance` | Default when `search` is present | In-memory score: exact title match → starts-with → contains → trigram. Tiebreak: `viewCount` desc |
| `newest` | Default when no `search` | DB-level `publishedAt DESC` |
| `popular` | Explicit | DB-level `viewCount DESC` |
| `price_asc` | Explicit | In-memory sort by display price low → high |
| `price_desc` | Explicit | In-memory sort by display price high → low |

**How search works (two-pass)**

1. **Pass 1 — Exact substring match**: searches `title`, `titleLower`, `searchKeywords`, and `brand.name` using PostgreSQL `ILIKE`.
2. **Pass 2 — Trigram fallback**: only runs if Pass 1 returns **zero results**. Uses `pg_trgm` `word_similarity(term, LOWER(title)) > 0.2` — compares against the best-matching word in the title (case-insensitive), enabling typo tolerance (e.g. `smrtphne` → `Smartphone`). All filters except the text condition are preserved.

> **Prerequisite**: `pg_trgm` must be enabled in PostgreSQL:
> ```sql
> CREATE EXTENSION IF NOT EXISTS pg_trgm;
> ```

**Side effect**: When `search` is provided, the term is automatically recorded in `search_logs` for the authenticated user or guest (fire-and-forget, does not affect response time).

**Request**
```
GET /marketplace/products?search=latop&page=1&limit=20
GET /marketplace/products?search=samsung&sortBy=popular&limit=10
GET /marketplace/products?search=phone&sortBy=price_asc&minPrice=1000&maxPrice=50000
X-Guest-ID: guest-uuid-123          (optional, for guests)
Authorization: Bearer <token>       (optional)
```

**Response**
```json
{
  "data": [
    {
      "id": "clx...",
      "productId": "SINGLE-LK-XXXXXXX",
      "title": "Laptop Pro 15",
      "slug": "laptop-pro-15",
      "price": 150000,
      "offerPrice": null,
      "discountPercentage": null,
      "thumbnail": "https://...",
      "viewCount": 842,
      "availability": true,
      "productType": "SINGLE",
      "brand": { "id": "...", "name": "Lenovo" },
      "category": { "id": "...", "name": "Laptops", "slug": "laptops" }
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

---

## 2. Search Suggestions

### `GET /marketplace/search/suggestions`

Returns real-time suggestions, search history, and trending categories.

**Auth:** Optional JWT. Also accepts `X-Guest-ID` header.

**Query Parameters**

| Param | Type | Required | Description |
|---|---|---|---|
| `q` | string | No | The search term typed so far. |

**Behavior**

| Condition | `history` | `trending` | `suggestions` |
|---|---|---|---|
| `q` absent or empty | Last 10 unique search terms | 8 trending L3 categories | `[]` |
| `q` present | `[]` | `[]` | Up to 8 product & brand matches |

- **History**: Most recent unique search terms for the user (by `userId`) or guest (by `guestId`). Returns `[]` if no identity is known.
- **Trending**: Level-3 categories sorted by total `viewCount` of their products (descending). Returns the 8 highest-traffic categories.
- **Suggestions**: Fast `ILIKE` substring match — products ordered by `viewCount` desc (up to 6), brands by name match (up to 3). Combined result capped at 8. No trigram in suggestions.

**Request — no keyword (show history + trending)**
```
GET /marketplace/search/suggestions
Authorization: Bearer <token>       (optional)
X-Guest-ID: guest-uuid-123          (optional)
```

**Response — no keyword**
```json
{
  "history": ["laptop", "samsung phone", "headphones"],
  "trending": [
    { "name": "Smartphones", "slug": "smartphones" },
    { "name": "Laptops", "slug": "laptops" },
    { "name": "Running Shoes", "slug": "running-shoes" }
  ],
  "suggestions": []
}
```

**Request — with keyword**
```
GET /marketplace/search/suggestions?q=lapt
```

**Response — with keyword**
```json
{
  "history": [],
  "trending": [],
  "suggestions": [
    { "type": "product", "text": "Laptop Pro 15", "slug": "laptop-pro-15" },
    { "type": "product", "text": "Laptop Stand Adjustable", "slug": "laptop-stand-adjustable" },
    { "type": "brand",   "text": "Lenovo", "slug": null }
  ]
}
```

**Suggestion item shape**

| Field | Type | Description |
|---|---|---|
| `type` | `"product"` \| `"brand"` | Item category |
| `text` | string | Display text (product title or brand name) |
| `slug` | string \| null | For products: URL slug. For brands: `null`. |

---

## 3. Clear Search History

### `DELETE /marketplace/search/history` — Clear All History

Removes **all** search history entries for the authenticated user or guest.

**Auth:** Optional JWT. Also accepts `X-Guest-ID` header. If neither is provided, the request is a no-op (204 returned).

**Request**
```
DELETE /marketplace/search/history
Authorization: Bearer <token>       (authenticated user)
X-Guest-ID: guest-uuid-123          (guest)
```

**Response**
```json
{
  "message": "Search history cleared",
  "deleted": 4
}
```

---

### `DELETE /marketplace/search/history/:term` — Remove One Term

Removes **all occurrences** of a specific search term from the user/guest history (the term may have been searched multiple times).

**Auth:** Optional JWT. Also accepts `X-Guest-ID` header.

**Path parameter**

| Param | Type | Description |
|---|---|---|
| `term` | string | The exact search term to remove (matched against stored lowercase-normalized value). |

**Request**
```
DELETE /marketplace/search/history/laptop
Authorization: Bearer <token>
```

**Response**
```json
{
  "message": "Search term removed from history",
  "term": "smrtphne"
}
```

> **Note:** The term is normalized (trimmed + lowercased) before matching, consistent with how it was recorded. Deleting a term that doesn't exist in history is a no-op — still returns 204.

---

## 4. Search Recording (Automatic)

Searches are recorded **automatically** when `GET /marketplace/products` is called with a non-empty `search` parameter.

- Stored in the `search_logs` table.
- Linked to `userId` (authenticated) or `guestId` (guest via `X-Guest-ID` header) — or neither.
- Fire-and-forget: recording failures are silently ignored and never affect the response.
- Used to populate the **history** section in the suggestions API.

There is **no separate record endpoint** — recording is a side effect of search.

---

## 5. Database: `search_logs` Table

| Column | Type | Notes |
|---|---|---|
| `id` | cuid | Primary key |
| `term` | string | Normalized (trimmed + lowercased) |
| `userId` | string? | Null for guests or anonymous |
| `guestId` | string? | Null for authenticated users |
| `searchedAt` | DateTime | Auto-set on create |

**Indexes**: `(userId, searchedAt)`, `(guestId, searchedAt)`, `(term)`

---

## 6. Setup Checklist

Before the search system is fully operational, run the following:

**1. Enable pg_trgm in PostgreSQL** (one-time, requires superuser):
```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

**2. Sync the `SearchLog` model to the database**:
```bash
npx prisma db push
```

---

## 7. Error Responses

All endpoints follow the standard NestJS error format:

```json
{
  "statusCode": 401,
  "message": "Unauthorized"
}
```

The suggestions and catalog endpoints never throw on missing auth — they gracefully degrade to guest/anonymous mode.
