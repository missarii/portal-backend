# Seller Hub Home API

Base URL: `http://localhost:3000`  
Auth: `Authorization: Bearer <seller_jwt_token>`  
Guard: Requires `isRegistrationComplete = true` — returns `403` otherwise.

---

## GET `/partners/ecommerce/home`

Returns everything needed to render the Seller Hub home screen in a single call.
The frontend determines which of the three states to render based on the flags returned.

### Rendering Logic

| Condition | Screen |
|-----------|--------|
| `store.isHolidayMode = true` | Holiday mode state |
| `products.length === 0` | Empty state — "Add Your First Product" |
| `products.length > 0` | Full home with carousel, order summary, insights |

---

### Response `200`

```json
{
  "store": {
    "name": "My Store",
    "isHolidayMode": false,
    "holidayModeStart": null,
    "holidayModeEnd": null
  },
  "products": [
    {
      "id": "cldxxxxxxxxxxxxxx",
      "productId": "PROD-LK-EC-12345678",
      "productType": "SINGLE",
      "title": "Samsung S25 Ultra AI Dual SIM Titanium Grey 12GB RAM 512GB 5G",
      "status": "APPROVED",
      "availability": true,
      "thumbnail": "https://cdn.example.com/thumb.jpg",
      "price": 999999,
      "offerPrice": 849999,
      "discountPercentage": 15
    }
  ],
  "orderSummary": {
    "pending": 3,
    "processing": 1,
    "readyToShip": 0
  },
  "insights": {
    "totalProducts": 2,
    "storeViews": 1,
    "productViews": 5
  }
}
```

---

### Field Reference

#### `store`

| Field | Type | Description |
|-------|------|-------------|
| `name` | `string \| null` | Store display name |
| `isHolidayMode` | `boolean` | Whether holiday mode is active |
| `holidayModeStart` | `datetime \| null` | Holiday mode start date |
| `holidayModeEnd` | `datetime \| null` | Holiday mode end date |

#### `products` — up to 4 items

Products shown in the carousel. Filtered by:
- `status` IN (`APPROVED`, `PENDING`, `UNDER_REVIEW`)
- `availability = true`
- Ordered by `createdAt DESC` (most recently added first)

| Field | Type | Description |
|-------|------|-------------|
| `id` | `string` | Internal product cuid |
| `productId` | `string \| null` | Public product ID (e.g. `PROD-LK-EC-XXXXXXXX`) |
| `productType` | `enum` | `SINGLE`, `VARIABLE`, `WHOLESALE_SINGLE`, `WHOLESALE_VARIABLE` |
| `title` | `string` | Product title |
| `status` | `enum` | Current product status |
| `availability` | `boolean` | Whether product is available for purchase |
| `thumbnail` | `string \| null` | Thumbnail URL. For variable products: resolved from the image-bearing variant level's first option. Falls back to product-level images. |
| `price` | `number` | Display price in LKR (lowest variant price for variable products) |
| `offerPrice` | `number \| null` | Active offer price if applicable |
| `discountPercentage` | `number \| null` | Calculated discount `%` when `offerPrice` is present |

#### `orderSummary`

Counts of active shipments for this seller grouped by status.

| Field | Type | Description |
|-------|------|-------------|
| `pending` | `number` | Orders awaiting acceptance (24h window) |
| `processing` | `number` | Accepted, being packed |
| `readyToShip` | `number` | Packed and waiting for pickup |

#### `insights`

| Field | Type | Description |
|-------|------|-------------|
| `totalProducts` | `number` | Count of approved + available (`availability = true`) products only |
| `storeViews` | `number` | Deduplicated store page views (1 per user/device per 24h) |
| `productViews` | `number` | Sum of deduplicated view counts across all seller products |

---

### Error Responses

| Status | Message | Reason |
|--------|---------|--------|
| `401` | Unauthorized | Missing or invalid JWT |
| `403` | Complete your registration before accessing the Seller Hub. | `isRegistrationComplete = false` |

---

## Store View Tracking

Store views are tracked on the buyer-facing store profile page:

### `GET /marketplace/sellers/:sellerId`

Every time a buyer (logged-in or guest) visits a seller's store page, a view is recorded using the same deduplication rules as product views:

- **1 view increment per user/device per 24 hours**
- Logged-in buyers tracked via `UserStoreView` table (by `userId`)
- Guests tracked via `StoreViewSession` table (by `X-Guest-ID` header)
- Guest sessions purged after **30 days** (nightly cron at 03:15)
- On login, guest store views are merged into the user's account via the sync endpoint

### `POST /marketplace/home/recently-viewed/sync`

Called after buyer login to merge guest localStorage history into the user's DB record. Now syncs **both** product views and store views in a single call.

**Request:**
```json
{ "guestId": "guest_abc123" }
```

**Response `200`:**
```json
{ "message": "View history synced successfully" }
```

---

## Schema Summary

New models added for store view tracking (mirrors product view tracking exactly):

| Model | Description |
|-------|-------------|
| `UserStoreView` | One record per `(userId, storeId)` pair — updated on each visit, viewCount incremented once per 24h |
| `StoreViewSession` | One record per `(guestId, storeId)` pair — same dedup logic for guests |

New fields added to `Store`:
- `viewCount Int @default(0)` — deduplicated total view count
