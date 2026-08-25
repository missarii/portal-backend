# Cart API Documentation

## Overview

Buyer shopping cart. All endpoints require JWT authentication (`Authorization: Bearer <token>`).

Base path: `/cart`

Shipping fees are configured via environment variables and returned in the cart response so the frontend can compute totals locally without extra API calls.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SHIPPING_BASE_FEE` | `500` | Flat fee per store covering the first `SHIPPING_BASE_WEIGHT_KG` kg (LKR) |
| `SHIPPING_BASE_WEIGHT_KG` | `1` | Weight (kg) included in the base fee — extra charge only kicks in above this |
| `SHIPPING_FEE_PER_KG` | `125` | Fee per additional kg (rounded up) beyond the base weight (LKR) |
| `SELLER_ACCEPT_DAYS` | `1` | Max days for seller to accept the order |
| `SELLER_SHIP_DAYS` | `3` | Max days for seller to pack and hand off to carrier after accepting |
| `DELIVERY_DAYS` | `3` | Max days for carrier to deliver |

---

## Shipping Formula

```
extraKgs       = ceil(max(0, totalWeightKg − SHIPPING_BASE_WEIGHT_KG))
shippingFee    = SHIPPING_BASE_FEE + extraKgs × SHIPPING_FEE_PER_KG
```

The base fee covers the first `SHIPPING_BASE_WEIGHT_KG` (default 1 kg). Any weight above that is rounded **up** to the next whole kg and charged at `SHIPPING_FEE_PER_KG` each.

**Examples** (defaults: base = 500, threshold = 1 kg, per-kg = 125):

| Total weight | Calculation | Fee |
|---|---|---|
| 0.7 kg | 500 + ceil(0) × 125 | **500 LKR** |
| 1.0 kg | 500 + ceil(0) × 125 | **500 LKR** |
| 1.1 kg | 500 + ceil(0.1) × 125 = 500 + 1 × 125 | **625 LKR** |
| 2.2 kg | 500 + ceil(1.2) × 125 = 500 + 2 × 125 | **750 LKR** |
| 3.0 kg | 500 + ceil(2.0) × 125 = 500 + 2 × 125 | **750 LKR** |
| 3.1 kg | 500 + ceil(2.1) × 125 = 500 + 3 × 125 | **875 LKR** |

- Weight is computed as the sum of `packageWeight × quantity` for each item in the store.
- Only selected items count toward shipping. A store with no selected items pays no base fee.
- `GET /cart` returns `shippingConfig: { baseFee, baseWeightKg, perKgFee }` so the frontend can run this formula locally for real-time updates. The backend re-applies it on every `/checkout/preview` call for accuracy.

---

## Key Behaviors

### All items default to selected
Checkboxes are frontend-only state — never stored. When the cart loads on any device, all items are pre-checked. This is standard e-commerce UX (Shopee, Lazada, Amazon all behave this way). The user unchecks items they want to defer; those unchecks are session-only.

### Adding an existing item merges quantities
`POST /cart/items` with a product+variant already in cart increments the quantity rather than creating a duplicate row. Stock and purchase-limit checks apply to the new combined total. The same merge behavior applies to `POST /cart/items/bulk` for `WHOLESALE_VARIABLE` products.

### Warnings, not auto-removal
If a product becomes unavailable, a variant gets disabled, or stock drops below the cart quantity after the item was added, the cart item is NOT auto-removed. Instead it comes back with a `warnings` array so the frontend can highlight the issue to the user. The user decides to remove it or wait.

### Product type rules

| Type | variantId required | Pricing | Stock validation |
|---|---|---|---|
| `SINGLE` | No | Price or offer price (date-checked) | Against singleProduct.stock |
| `VARIABLE` | Yes | Variant price or variant offer price (date-checked) | Against variant.stock |
| `WHOLESALE_SINGLE` | No | Tier lookup by quantity | MOQ + wholesaleSingleProduct.stock |
| `WHOLESALE_VARIABLE` | Yes | Tier lookup by **combined** quantity across all variants of the same product (product-level tiers) | MOQ against combined total; stock against individual variant |

For **carton-based wholesale** discount types (`CARTON_FIXED_PRICE`, `CARTON_DISCOUNT_AMOUNT`, `CARTON_DISCOUNT_PERCENTAGE`): quantity is in units, the tier is selected by `Math.floor(quantity / unitsPerCarton)`.

### Platform quantity caps

These are hard limits enforced on every add and update, regardless of stock or seller-set purchase limits:

| Product type | Maximum per cart item |
|---|---|
| `SINGLE` | 15 units |
| `VARIABLE` | 15 units per variant row |
| `WHOLESALE_SINGLE` | 1,000 units |
| `WHOLESALE_VARIABLE` | 1,000 units per variant row |

**Effective ceiling** = `min(stock, platformCap, sellerPurchaseLimit)`. The `maximumQuantity` field in the response already reflects this computation — the frontend can use it directly to clamp the + button without needing to know the rules.

Error messages returned when a cap is exceeded:
- Retail: `"Maximum 15 units per order for this product"`
- Wholesale Single: `"Maximum 1,000 units per order"`
- Wholesale Variable (per variant): `"Maximum 1,000 units per order for this variant"`

### WHOLESALE_VARIABLE combined quantity pricing

`WHOLESALE_VARIABLE` products have price tiers defined at the **product level**, not per-variant. A buyer may split their order across multiple variants (e.g., 3 × Red + 5 × Blue = 8 units total). The tier lookup uses the **combined total** of all variants of the same product, not the quantity of any single variant.

**Example:**
- Tier 1: 1–9 units → LKR 500/unit
- Tier 2: 10–49 units → LKR 450/unit
- Cart has 6 × Red + 5 × Blue = 11 units combined → **both variants price at LKR 450/unit**

This means:
- Adding a new variant of a product already in the cart may lower the unit price on all existing variants of that product.
- Removing a variant may raise the unit price on remaining variants.
- The MOQ check applies to the combined total, not per-variant. Error message: `"Minimum order quantity is {moq} units total across all variants"`.

After any quantity change to a `WHOLESALE_VARIABLE` item, call **`GET /cart`** to refresh all sibling variant prices. The response from `PATCH /cart/items/:itemId` returns the updated price for the changed item only, based on the new combined total at that moment.

---

## Cart Item Shape

All item-returning endpoints return this shape. The example below shows a `VARIABLE` (retail) item:

```json
{
  "id": "<cartItemId>",
  "quantity": 2,
  "minimumQuantity": null,
  "maximumQuantity": 8,
  "stock": null,
  "wholesaleprice": null,
  "addedAt": "2026-04-28T10:00:00.000Z",
  "product": {
    "id": "<internal_cuid>",
    "productId": "PR-LK-XXXXXXX",
    "productType": "VARIABLE",
    "title": "Samsung Galaxy S25 Ultra",
    "slug": "samsung-galaxy-s25-ultra",
    "primaryImage": "https://s3.amazonaws.com/...",
    "thumbnailImage": "https://s3.amazonaws.com/...thumb",
    "availability": true,
    "status": "APPROVED",
    "seller": {
      "id": "<sellerAccountId>",
      "storeName": "TechStore LK",
      "storeId": "PTS-LK-EC-XXXXXXXX",
      "logo": "https://s3.amazonaws.com/..."
    }
  },
  "variant": {
    "id": "<variantId>",
    "variantName": "Desert Titanium Titan - Middle East Version - 512GB",
    "options": [
      { "levelName": "Color Family", "value": "Desert Titanium Titan" },
      { "levelName": "Version", "value": "Middle East Version" },
      { "levelName": "Storage", "value": "512GB" }
    ],
    "stock": 8,
    "isEnabled": true,
    "status": "ACTIVE"
  },
  "pricing": {
    "effectiveUnitPrice": 189999,
    "originalUnitPrice": 219999,
    "totalPrice": 379998,
    "hasOffer": true
  },
  "packageWeight": 0.4,
  "warnings": []
}
```

A `WHOLESALE_VARIABLE` item looks different in a few places:

```json
{
  "id": "<cartItemId>",
  "quantity": 6,
  "minimumQuantity": 10,
  "maximumQuantity": null,
  "stock": null,
  "wholesaleprice": {
    "discountType": "FIXED_PRICE",
    "priceTiers": [
      { "minQuantity": 10, "unitPrice": 500, "finalUnitPrice": 500 },
      { "minQuantity": 30, "unitPrice": 450, "finalUnitPrice": 450 }
    ]
  },
  "addedAt": "2026-04-28T10:00:00.000Z",
  "product": { "...productType": "WHOLESALE_VARIABLE", "..." },
  "variant": {
    "id": "<variantId>",
    "variantName": "White - Medium",
    "options": [
      { "levelName": "Color", "value": "White" },
      { "levelName": "Size", "value": "Medium" }
    ],
    "stock": 100,
    "maximumQuantity": 100,
    "availability": true,
    "status": "ACTIVE"
  },
  "pricing": {
    "effectiveUnitPrice": 450,
    "originalUnitPrice": null,
    "totalPrice": 2700,
    "hasOffer": false,
    "combinedQuantity": 11
  },
  "packageWeight": 0.2,
  "warnings": []
}
```

### Field reference

| Field | Type | Notes |
|---|---|---|
| `minimumQuantity` | `number \| null` | MOQ for `WHOLESALE_SINGLE` / `WHOLESALE_VARIABLE`; `null` for retail. Use to clamp the − button. |
| `maximumQuantity` | `number \| null` | Platform ceiling for `SINGLE`, `VARIABLE`, `WHOLESALE_SINGLE`. Already accounts for stock, seller purchaseLimit, and the platform cap — use directly for the + button. `null` for `WHOLESALE_VARIABLE` (each variant has its own `variant.maximumQuantity`). |
| `stock` | `number \| null` | Available stock for `SINGLE` and `WHOLESALE_SINGLE`; `null` for variant products (use `variant.stock` instead). Use to clamp the + button. |
| `wholesaleprice` | `object \| null` | `null` for retail products. For wholesale: `{ discountType, priceTiers }` — the full tier table so the frontend can render the tier breakdown and compute price changes locally. |
| `variant` | `object \| null` | `null` for `SINGLE` and `WHOLESALE_SINGLE`. Contains `id`, `variantName`, `options[]`, `stock`, and type-specific fields (`isEnabled`+`status` for `VARIABLE`; `availability`+`status`+`maximumQuantity` for `WHOLESALE_VARIABLE`). |
| `variant.options` | `{ levelName, value }[]` | The individual option attributes that make up this variant (e.g. `[{ levelName: "Color", value: "Red" }, { levelName: "Size", value: "M" }]`). Use these to render the attribute rows in the cart UI instead of parsing `variantName`. |
| `variant.maximumQuantity` | `number` (`WHOLESALE_VARIABLE` only) | `min(variant.stock, 1000)` — the ceiling for this specific variant's + button. |
| `pricing.originalUnitPrice` | `number \| null` | Original price when offer is active; `null` for no-offer and all wholesale items. |
| `pricing.hasOffer` | `boolean` | `true` only for retail items (`SINGLE`/`VARIABLE`) with an active date-valid offer price. |
| `pricing.combinedQuantity` | `number` (absent for non-wholesale-variable) | Sum of all variant quantities for this product in the cart. Drives tier lookup. Only present on `WHOLESALE_VARIABLE` items. |

**`warnings`** — array of string codes. Possible values:

| Code | Meaning |
|---|---|
| `PRODUCT_UNAVAILABLE` | Product is no longer approved or has availability=false |
| `VARIANT_UNAVAILABLE` | Variant is disabled or has status other than ACTIVE |
| `INSUFFICIENT_STOCK` | Cart quantity exceeds current stock |
| `BELOW_MINIMUM_ORDER_QUANTITY` | Cart quantity is below the wholesale MOQ (`WHOLESALE_SINGLE` only — see note) |

> **Note:** `BELOW_MINIMUM_ORDER_QUANTITY` is **not** raised per-item for `WHOLESALE_VARIABLE` products. The MOQ is enforced at add/update time against the combined total. If a sibling variant is later removed and the remaining combined total drops below MOQ, no warning is generated — the frontend should show an informational note instead.

---

## Endpoints

---

### 1. Get Cart

**GET** `/cart`

**JWT Required.**

Returns the full cart grouped by seller store, plus the shipping config for frontend calculations.

**Success Response `200`:**

The example below shows all four product types across three stores. `WHOLESALE_VARIABLE` variants are grouped under one product entry; all other types are flat items.

```json
{
  "shippingConfig": {
    "baseFee": 50,
    "perKgFee": 30
  },
  "stores": [

    {
      "sellerId": "seller_cuid_001",
      "storeName": "TechStore LK",
      "storeId": "PTS-LK-EC-00000001",
      "logo": "https://s3.amazonaws.com/portal/stores/techstore-logo.jpg",
      "items": [

        {
          "id": "cart_item_001",
          "quantity": 2,
          "minimumQuantity": null,
          "maximumQuantity": 10,
          "stock": 10,
          "wholesaleprice": null,
          "addedAt": "2026-05-03T08:00:00.000Z",
          "product": {
            "id": "prod_cuid_001",
            "productId": "PR-LK-0000001",
            "productType": "SINGLE",
            "title": "Sony WH-1000XM5 Wireless Headphones",
            "slug": "sony-wh-1000xm5-wireless-headphones",
            "primaryImage": "https://s3.amazonaws.com/portal/products/sony-xm5.jpg",
            "thumbnailImage": "https://s3.amazonaws.com/portal/products/sony-xm5-thumb.jpg",
            "availability": true,
            "status": "APPROVED",
            "seller": {
              "id": "seller_cuid_001",
              "storeName": "TechStore LK",
              "storeId": "PTS-LK-EC-00000001",
              "logo": "https://s3.amazonaws.com/portal/stores/techstore-logo.jpg"
            }
          },
          "variant": null,
          "pricing": {
            "effectiveUnitPrice": 45000,
            "originalUnitPrice": 55000,
            "totalPrice": 90000,
            "hasOffer": true
          },
          "packageWeight": 0.35,
          "warnings": []
        },

        {
          "id": "cart_item_002",
          "quantity": 1,
          "minimumQuantity": null,
          "maximumQuantity": 8,
          "stock": null,
          "wholesaleprice": null,
          "addedAt": "2026-05-03T08:05:00.000Z",
          "product": {
            "id": "prod_cuid_002",
            "productId": "PR-LK-0000002",
            "productType": "VARIABLE",
            "title": "Samsung Galaxy S25 Ultra",
            "slug": "samsung-galaxy-s25-ultra",
            "primaryImage": "https://s3.amazonaws.com/portal/products/s25-ultra.jpg",
            "thumbnailImage": "https://s3.amazonaws.com/portal/products/s25-ultra-thumb.jpg",
            "availability": true,
            "status": "APPROVED",
            "seller": {
              "id": "seller_cuid_001",
              "storeName": "TechStore LK",
              "storeId": "PTS-LK-EC-00000001",
              "logo": "https://s3.amazonaws.com/portal/stores/techstore-logo.jpg"
            }
          },
          "variant": {
            "id": "variant_cuid_001",
            "variantName": "Titanium Black - 256GB",
            "options": [
              { "levelName": "Color", "value": "Titanium Black" },
              { "levelName": "Storage", "value": "256GB" }
            ],
            "stock": 8,
            "isEnabled": true,
            "status": "ACTIVE"
          },
          "pricing": {
            "effectiveUnitPrice": 189999,
            "originalUnitPrice": null,
            "totalPrice": 189999,
            "hasOffer": false
          },
          "packageWeight": 0.4,
          "warnings": []
        }

      ]
    },

    {
      "sellerId": "seller_cuid_002",
      "storeName": "Office Supplies LK",
      "storeId": "PTS-LK-EC-00000002",
      "logo": null,
      "items": [

        {
          "id": "cart_item_003",
          "quantity": 50,
          "minimumQuantity": 20,
          "maximumQuantity": 500,
          "stock": 500,
          "wholesaleprice": {
            "discountType": "DISCOUNT_PERCENTAGE",
            "priceTiers": [
              { "minQuantity": 20, "unitPrice": 1000, "discountPercentage": 10, "finalUnitPrice": 900 },
              { "minQuantity": 50, "unitPrice": 1000, "discountPercentage": 15, "finalUnitPrice": 850 },
              { "minQuantity": 100, "unitPrice": 1000, "discountPercentage": 22, "finalUnitPrice": 780 }
            ]
          },
          "addedAt": "2026-05-03T08:10:00.000Z",
          "product": {
            "id": "prod_cuid_003",
            "productId": "WHOLESALE-LK-0000001",
            "productType": "WHOLESALE_SINGLE",
            "title": "A4 Paper Ream — Box of 5",
            "slug": "a4-paper-ream-box-of-5",
            "primaryImage": "https://s3.amazonaws.com/portal/products/a4-paper.jpg",
            "thumbnailImage": "https://s3.amazonaws.com/portal/products/a4-paper-thumb.jpg",
            "availability": true,
            "status": "APPROVED",
            "seller": {
              "id": "seller_cuid_002",
              "storeName": "Office Supplies LK",
              "storeId": "PTS-LK-EC-00000002",
              "logo": null
            }
          },
          "variant": null,
          "pricing": {
            "effectiveUnitPrice": 850,
            "originalUnitPrice": null,
            "totalPrice": 42500,
            "hasOffer": false
          },
          "packageWeight": 2.5,
          "warnings": []
        }

      ]
    },

    {
      "sellerId": "seller_cuid_003",
      "storeName": "Fabric House LK",
      "storeId": "PTS-LK-EC-00000003",
      "logo": "https://s3.amazonaws.com/portal/stores/fabrichouse-logo.jpg",
      "items": [

        {
          "productType": "WHOLESALE_VARIABLE",
          "minimumQuantity": 10,
          "maximumQuantity": null,
          "stock": null,
          "wholesaleprice": {
            "discountType": "FIXED_PRICE",
            "priceTiers": [
              { "minQuantity": 10, "unitPrice": 500, "finalUnitPrice": 500 },
              { "minQuantity": 30, "unitPrice": 450, "finalUnitPrice": 450 },
              { "minQuantity": 100, "unitPrice": 400, "finalUnitPrice": 400 }
            ]
          },
          "product": {
            "id": "prod_cuid_004",
            "productId": "WHOLESALE-VAR-LK-0000001",
            "productType": "WHOLESALE_VARIABLE",
            "title": "Cotton Round-Neck T-Shirt",
            "slug": "cotton-round-neck-t-shirt",
            "primaryImage": "https://s3.amazonaws.com/portal/products/tshirt.jpg",
            "thumbnailImage": "https://s3.amazonaws.com/portal/products/tshirt-thumb.jpg",
            "availability": true,
            "status": "APPROVED",
            "seller": {
              "id": "seller_cuid_003",
              "storeName": "Fabric House LK",
              "storeId": "PTS-LK-EC-00000003",
              "logo": "https://s3.amazonaws.com/portal/stores/fabrichouse-logo.jpg"
            }
          },
          "combinedQuantity": 11,
          "combinedTotalPrice": 4950,
          "variants": [
            {
              "cartItemId": "cart_item_004",
              "quantity": 6,
              "addedAt": "2026-05-03T08:15:00.000Z",
              "variant": {
                "id": "wv_variant_red_m",
                "variantName": "Red - M",
                "options": [
                  { "levelName": "Color", "value": "Red" },
                  { "levelName": "Size", "value": "M" }
                ],
                "stock": 100,
                "maximumQuantity": 100,
                "availability": true,
                "status": "ACTIVE"
              },
              "pricing": {
                "effectiveUnitPrice": 450,
                "totalPrice": 2700
              },
              "packageWeight": 0.2,
              "warnings": []
            },
            {
              "cartItemId": "cart_item_005",
              "quantity": 5,
              "addedAt": "2026-05-03T08:16:00.000Z",
              "variant": {
                "id": "wv_variant_blue_m",
                "variantName": "Blue - M",
                "options": [
                  { "levelName": "Color", "value": "Blue" },
                  { "levelName": "Size", "value": "M" }
                ],
                "stock": 80,
                "maximumQuantity": 80,
                "availability": true,
                "status": "ACTIVE"
              },
              "pricing": {
                "effectiveUnitPrice": 450,
                "totalPrice": 2250
              },
              "packageWeight": 0.2,
              "warnings": []
            }
          ]
        }

      ]
    }

  ],
  "totalItems": 5,
  "itemCount": 64
}
```

`totalItems` — number of distinct rows in `cart_items` (one per variant for `WHOLESALE_VARIABLE`).
`itemCount` — sum of all quantities across all rows (`2 + 1 + 50 + 6 + 5 = 64`).

If the user has never added anything, `stores` is `[]`.

---

### 2. Add Item to Cart

**POST** `/cart/items`

**JWT Required.**

For `SINGLE`, `VARIABLE`, and `WHOLESALE_SINGLE` products. Use `POST /cart/items/bulk` for `WHOLESALE_VARIABLE` instead (see endpoint 3).

If the same product+variant is already in the cart the quantity is incremented, not duplicated.

**Request Body:**
```json
{
  "productId": "<internal_cuid or public productId>",
  "variantId": "<variantId>",
  "quantity": 2
}
```

| Field | Required | Notes |
|---|---|---|
| `productId` | Yes | Internal CUID or public productId |
| `variantId` | Conditional | Required for `VARIABLE`. Must be omitted for `SINGLE` and `WHOLESALE_SINGLE`. Do not use this endpoint for `WHOLESALE_VARIABLE`. |
| `quantity` | Yes | Min 1. For `WHOLESALE_SINGLE`, must be ≥ MOQ. |

**Success Response `200`:** Cart item shape (the added/updated item).

**Error Responses:**
- `400 Bad Request` — variantId mismatch, stock exceeded, below MOQ, purchase limit exceeded
- `404 Not Found` — product not found / not approved / not available; variant not found

---

### 3. Add Multiple Variants to Cart (WHOLESALE_VARIABLE only)

**POST** `/cart/items/bulk`

**JWT Required.**

Use this endpoint when the buyer taps "Add to Cart" from a `WHOLESALE_VARIABLE` product page. The UI lets them select quantities for multiple variants at once (e.g. White-S: 3, White-M: 5, White-L: 0). All selected variants are saved in a single transaction.

If a variant is already in the cart its quantity is incremented by the amount sent. Variants sent with `quantity: 0` are ignored.

**Request Body:**
```json
{
  "productId": "<internal_cuid or public productId>",
  "variants": [
    { "variantId": "wv_variant_white_small",  "quantity": 3 },
    { "variantId": "wv_variant_white_medium", "quantity": 5 },
    { "variantId": "wv_variant_white_large",  "quantity": 0 }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `productId` | Yes | Internal CUID or public productId. Must resolve to a `WHOLESALE_VARIABLE` product. |
| `variants` | Yes | Array of `{ variantId, quantity }`. Min 1 entry. |
| `variants[].variantId` | Yes | The specific variant to add. |
| `variants[].quantity` | Yes | Min 0. Entries with `quantity: 0` are skipped. |

**MOQ check:** The server sums all non-zero quantities in the request plus any existing quantities for other variants of this product already in cart. The combined total must meet the product's MOQ. If it doesn't:

```json
400 Bad Request
{ "message": "Minimum order quantity is 10 units total across all variants" }
```

**Success Response `200`:** Array of cart item shapes for **all variants of this product** currently in the cart (not just the ones just added). Each item includes `pricing.combinedQuantity` reflecting the new total.

```json
[
  {
    "id": "cart_item_001",
    "quantity": 3,
    "minimumQuantity": 10,
    "stock": null,
    "variant": { "id": "wv_variant_white_small", "variantName": "White - Small", "stock": 100, "availability": true, "status": "ACTIVE" },
    "pricing": {
      "effectiveUnitPrice": 450,
      "originalUnitPrice": null,
      "totalPrice": 1350,
      "hasOffer": false,
      "combinedQuantity": 8
    },
    "..."
  },
  {
    "id": "cart_item_002",
    "quantity": 5,
    "minimumQuantity": 10,
    "stock": null,
    "variant": { "id": "wv_variant_white_medium", "variantName": "White - Medium", "stock": 80, "availability": true, "status": "ACTIVE" },
    "pricing": {
      "effectiveUnitPrice": 450,
      "originalUnitPrice": null,
      "totalPrice": 2250,
      "hasOffer": false,
      "combinedQuantity": 8
    },
    "..."
  }
]
```

**How DB rows are created:**

Each variant becomes its own row in `cart_items` with the same `productId` but a different `variantId`:

| cartId | productId | variantId | quantity |
|---|---|---|---|
| `cart_001` | `prod_cuid_004` | `wv_variant_white_small` | 3 |
| `cart_001` | `prod_cuid_004` | `wv_variant_white_medium` | 5 |

`combinedQuantity` is never stored — it is computed fresh on every read as the sum of all rows sharing the same `cartId + productId`.

**Error Responses:**
- `400 Bad Request` — product is not `WHOLESALE_VARIABLE`, all quantities are 0, combined total below MOQ, stock exceeded for a variant
- `404 Not Found` — product not found / not approved / not available; variant not found

---

### 4. Update Item Quantity

**PATCH** `/cart/items/:itemId`

**JWT Required.**

Updates the quantity of a specific cart item. Replaces (does not add to) the existing quantity.

**Path Parameters:**

| Param | Description |
|---|---|
| `itemId` | Cart item ID |

**Request Body:**
```json
{
  "quantity": 3
}
```

**Success Response `200`:** Updated cart item shape. For `WHOLESALE_VARIABLE`, `pricing.combinedQuantity` and `pricing.effectiveUnitPrice` reflect the new combined total. Other variants of the same product are **not** updated in this response — call `GET /cart` to get refreshed prices for all of them.

**Error Responses:**
- `400 Bad Request` — quantity below MOQ, exceeds stock, exceeds purchase limit. For `WHOLESALE_VARIABLE` MOQ errors the message is: `"Minimum order quantity is {moq} units total across all variants"`
- `404 Not Found` — item not in cart

---

### 5. Move Item to Wishlist

**POST** `/cart/items/:cartItemId/move-to-wishlist`

**JWT Required.**

Moves a cart item to the wishlist and removes it from the cart. The cart item is **always removed** regardless of the wishlist outcome (e.g. product deactivated, already wishlisted).

**Path Parameters:**

| Param | Description |
|---|---|
| `cartItemId` | Cart item ID |

**Success Response `200 OK`:**

```json
{
  "cartItemRemoved": true,
  "wishlistStatus": "added",
  "wishlistItemId": "clxyz123",
  "productId": "clprod456",
  "addedAt": "2026-06-15T10:30:00.000Z"
}
```

**`wishlistStatus` values:**

| Value | Meaning |
|-------|---------|
| `added` | Product successfully added to wishlist |
| `already_in_wishlist` | Product was already in wishlist — cart item still removed |
| `product_unavailable` | Product was deactivated after being added to cart — cart item still removed, not added to wishlist |

**`wishlistItemId` and `addedAt`** are `null` when `wishlistStatus` is not `added`.

**Error Responses:**
- `404 Not Found` — cart item not found or does not belong to user

---

### 6. Remove Item

**DELETE** `/cart/items/:itemId`

**JWT Required.**

Removes a single item from the cart.

**Path Parameters:**

| Param | Description |
|---|---|
| `itemId` | Cart item ID |

**Success Response `204 No Content`**

**Error Responses:**
- `404 Not Found` — item not in cart

---

### 6. Remove Selected Items (Bulk Delete)

**DELETE** `/cart/items`

**JWT Required.**

Removes multiple cart items in one request. All IDs must belong to the authenticated user's cart — if any ID is invalid or belongs to another user the entire request is rejected and nothing is deleted.

**Request Body:**
```json
{
  "cartItemIds": ["cart_item_001", "cart_item_004", "cart_item_005"]
}
```

| Field | Constraints |
|---|---|
| `cartItemIds` | string[], 1–100 items |

**Success Response `204 No Content`**

**Error Responses:**
- `400 Bad Request` — one or more IDs not found in this user's cart (message lists the invalid IDs)
- `404 Not Found` — cart not found

---

### 7. Update Quantity from Checkout Page

**PATCH** `/cart/checkout/items/:itemId`

**JWT Required.**

Updates the quantity of a cart item. Identical behavior to `PATCH /cart/items/:itemId` — replaces the existing quantity and returns the updated item.

Same stock, MOQ, and platform cap validation applies. For `WHOLESALE_VARIABLE` items the MOQ check uses the combined total of all variants of that product.

**Path Parameters:**

| Param | Description |
|---|---|
| `itemId` | Cart item ID |

**Request Body:**
```json
{
  "quantity": 3
}
```

| Field | Constraints |
|---|---|
| `quantity` | integer, min 1 |

**Success Response `200`:** Updated cart item shape. For `WHOLESALE_VARIABLE`, `pricing.combinedQuantity` and `pricing.effectiveUnitPrice` reflect the new combined total. Other variants of the same product are **not** updated in this response — call `GET /cart` to get refreshed prices for all of them.

**Error Responses:**
- `400 Bad Request` — quantity below MOQ, exceeds stock, exceeds purchase limit. For `WHOLESALE_VARIABLE` MOQ errors the message is: `"Minimum order quantity is {moq} units total across all variants"`
- `404 Not Found` — item not in cart

> **Note:** This updates the underlying cart item row. If the buyer navigates back to the cart after changing quantity here, the cart will reflect the new quantity. If you need a refreshed checkout preview after updating, call `POST /cart/checkout/preview` separately.

---

### 8. Clear Cart

**DELETE** `/cart`

**JWT Required.**

Removes all items from the cart. The cart record itself is kept.

**Success Response `204 No Content`**

---

### 9. Checkout Preview

**POST** `/cart/checkout/preview`

**JWT Required.**

Server-side price and shipping computation for a subset of cart items (the checked ones). Call this when the user taps the checkout button. The backend recomputes all prices fresh — never trust the totals the frontend displays.

**Request Body:**
```json
{
  "selectedCartItemIds": ["itemId1", "itemId2", "itemId5"]
}
```

| Field | Constraints |
|---|---|
| `selectedCartItemIds` | string[], 1–100 items, all must belong to this user's cart |

**Success Response `200`:**

`WHOLESALE_VARIABLE` products are **grouped** under a single product entry (same shape as `GET /cart`). All other product types are flat items.

```json
{
  "stores": [
    {
      "sellerId": "seller_cuid_001",
      "storeName": "TechStore LK",
      "storeId": "PTS-LK-EC-00000001",
      "logo": "https://s3.amazonaws.com/portal/stores/techstore-logo.jpg",
      "items": [

        {
          "cartItemId": "cart_item_002",
          "productId": "PR-LK-0000002",
          "productType": "VARIABLE",
          "title": "Samsung Galaxy S25 Ultra",
          "primaryImage": "https://s3.amazonaws.com/portal/products/s25-ultra.jpg",
          "thumbnailImage": "https://s3.amazonaws.com/portal/products/s25-ultra-thumb.jpg",
          "variantName": "Titanium Black - 256GB",
          "options": [
            { "levelName": "Color", "value": "Titanium Black" },
            { "levelName": "Storage", "value": "256GB" }
          ],
          "quantity": 2,
          "unitPrice": 189999,
          "originalUnitPrice": null,
          "hasOffer": false,
          "totalPrice": 379998,
          "wholesaleprice": null,
          "packageWeight": 0.4
        },

        {
          "cartItemId": "cart_item_001",
          "productId": "PR-LK-0000001",
          "productType": "SINGLE",
          "title": "Sony WH-1000XM5 Wireless Headphones",
          "primaryImage": "https://s3.amazonaws.com/portal/products/sony-xm5.jpg",
          "thumbnailImage": "https://s3.amazonaws.com/portal/products/sony-xm5-thumb.jpg",
          "variantName": null,
          "options": null,
          "quantity": 2,
          "unitPrice": 45000,
          "originalUnitPrice": 55000,
          "hasOffer": true,
          "totalPrice": 90000,
          "wholesaleprice": null,
          "packageWeight": 0.35
        }

      ],
      "storeSubtotal": 469998,
      "totalWeight": 1.500,
      "shippingFee": 625,
      "storeTotal": 470623
    },

    {
      "sellerId": "seller_cuid_002",
      "storeName": "Office Supplies LK",
      "storeId": "PTS-LK-EC-00000002",
      "logo": null,
      "items": [

        {
          "cartItemId": "cart_item_003",
          "productId": "WHOLESALE-LK-0000001",
          "productType": "WHOLESALE_SINGLE",
          "title": "A4 Paper Ream — Box of 5",
          "primaryImage": "https://s3.amazonaws.com/portal/products/a4-paper.jpg",
          "thumbnailImage": "https://s3.amazonaws.com/portal/products/a4-paper-thumb.jpg",
          "variantName": null,
          "options": null,
          "quantity": 50,
          "unitPrice": 850,
          "originalUnitPrice": null,
          "hasOffer": false,
          "totalPrice": 42500,
          "wholesaleprice": {
            "discountType": "DISCOUNT_PERCENTAGE",
            "priceTiers": [
              { "minQuantity": 20, "unitPrice": 1000, "discountPercentage": 10, "finalUnitPrice": 900 },
              { "minQuantity": 50, "unitPrice": 1000, "discountPercentage": 15, "finalUnitPrice": 850 },
              { "minQuantity": 100, "unitPrice": 1000, "discountPercentage": 22, "finalUnitPrice": 780 }
            ]
          },
          "packageWeight": 2.5
        },

        {
          "productType": "WHOLESALE_VARIABLE",
          "productId": "WHOLESALE-VAR-LK-0000001",
          "title": "Cotton Round-Neck T-Shirt",
          "primaryImage": "https://s3.amazonaws.com/portal/products/tshirt.jpg",
          "thumbnailImage": "https://s3.amazonaws.com/portal/products/tshirt-thumb.jpg",
          "wholesaleprice": {
            "discountType": "FIXED_PRICE",
            "priceTiers": [
              { "minQuantity": 10, "unitPrice": 500, "finalUnitPrice": 500 },
              { "minQuantity": 30, "unitPrice": 450, "finalUnitPrice": 450 },
              { "minQuantity": 100, "unitPrice": 400, "finalUnitPrice": 400 }
            ]
          },
          "combinedQuantity": 11,
          "combinedTotalPrice": 4950,
          "variants": [
            {
              "cartItemId": "cart_item_004",
              "variantName": "Red - M",
              "options": [
                { "levelName": "Color", "value": "Red" },
                { "levelName": "Size", "value": "M" }
              ],
              "quantity": 6,
              "unitPrice": 450,
              "totalPrice": 2700,
              "packageWeight": 0.2
            },
            {
              "cartItemId": "cart_item_005",
              "variantName": "Blue - M",
              "options": [
                { "levelName": "Color", "value": "Blue" },
                { "levelName": "Size", "value": "M" }
              ],
              "quantity": 5,
              "unitPrice": 450,
              "totalPrice": 2250,
              "packageWeight": 0.2
            }
          ]
        }

      ],
      "storeSubtotal": 47450,
      "totalWeight": 127.200,
      "shippingFee": 16375,
      "storeTotal": 63825
    }

  ],
  "subtotal": 517448,
  "totalShipping": 17000,
  "grandTotal": 534448,
  "estimatedDelivery": {
    "earliest": "2026-05-14",
    "latest": "2026-05-19"
  }
}
```

**Flat item field notes** (all types except `WHOLESALE_VARIABLE`):

| Field | Notes |
|---|---|
| `productId` | Public-facing product ID (e.g. `PR-LK-0000001`). Use for order reference display. |
| `productType` | One of `SINGLE`, `VARIABLE`, `WHOLESALE_SINGLE`. |
| `primaryImage` / `thumbnailImage` | Product image URLs for the checkout line item. |
| `options` | `null` for non-variant products. For `VARIABLE`: structured `[{ levelName, value }]` list — use these to render attribute rows instead of parsing `variantName`. |
| `originalUnitPrice` | Non-null only for retail (`SINGLE`/`VARIABLE`) items with an active offer. Use to show crossed-out original price. |
| `hasOffer` | `true` only for retail items with an active date-valid offer price. |
| `wholesaleprice` | `null` for retail. For `WHOLESALE_SINGLE`: `{ discountType, priceTiers }` — show the tier table so the buyer can see which tier they qualified for. |
| `logo` | Store logo URL (per store, may be `null` if seller has not set one). |

**`WHOLESALE_VARIABLE` grouped entry fields:**

| Field | Notes |
|---|---|
| `productType` | Always `"WHOLESALE_VARIABLE"`. |
| `productId` | Public-facing product ID. |
| `title` | Product title — shown once as the group header. |
| `primaryImage` / `thumbnailImage` | Product-level image for the group header. |
| `wholesaleprice` | `{ discountType, priceTiers }` — shared across all variants; shown once per group. |
| `combinedQuantity` | Total units across all selected variants of this product. Drove the tier lookup. |
| `combinedTotalPrice` | Sum of `unitPrice × quantity` across all variants in this group. Use for the group subtotal display. |
| `variants[].cartItemId` | The individual cart item ID for this variant row. |
| `variants[].variantName` | Full variant name string (e.g. `"Red - M"`). |
| `variants[].options` | `[{ levelName, value }]` — use to render individual attribute rows. |
| `variants[].unitPrice` | Effective unit price (same for all variants — tier is product-level). |
| `variants[].totalPrice` | `unitPrice × quantity` for this variant. |
| `variants[].packageWeight` | Per-unit weight for this variant (kg). |

**`totalWeight`** is in kg, rounded to 3 decimal places.
**`shippingFee`** applies the same formula as the cart shipping formula above.
**`estimatedDelivery`** — platform-wide delivery window. Saturday counts as a working day; only Sunday is excluded.
- `earliest` = today + `SELLER_ACCEPT_DAYS` + `DELIVERY_DAYS` (= 1+3 = **4 working days**) — seller accepts and ships immediately
- `latest` = today + `SELLER_ACCEPT_DAYS` + `SELLER_SHIP_DAYS` + `DELIVERY_DAYS` (= 1+3+3 = **7 working days**) — all stages take full time

Dates are `YYYY-MM-DD` strings. Example ordered Monday 11 May 2026: `earliest = 2026-05-15`, `latest = 2026-05-19`.

**Error Responses:**
- `400 Bad Request` — cart is empty, no items selected, or an ID doesn't belong to this cart

---

### 10. Koombiyo Pickup Points

**GET** `/pickup-points`

**JWT Required.**

Returns all active Koombiyo Delivery pickup point branches, split into three groups based on the buyer's default delivery address. Use this on the checkout page so the buyer can choose a pickup point close to them.

**No request body or query params.**

**Success Response `200`:**

```json
{
  "suggested": [
    {
      "id": "clxxx001",
      "name": "Kandy",
      "address": "161, Katugastota Road, Kandy",
      "phoneNumbers": ["0768704682", "0812227509"],
      "googleMapsUrl": null,
      "weekdayHours": "8:30 AM - 5:30 PM",
      "saturdayHours": "8:30 AM - 1:30 PM",
      "district": { "id": "dist_cuid_kdy", "name": "Kandy" },
      "city": { "id": "city_cuid_kandytown", "name": "Kandy Town" }
    }
  ],
  "others": [
    {
      "id": "clxxx002",
      "name": "Kandy - Fulfilment",
      "address": "No 18/2/D 01, Gohagoda Rd, Katugastota",
      "phoneNumbers": ["0761413157"],
      "googleMapsUrl": null,
      "weekdayHours": "8:30 AM - 5:30 PM",
      "saturdayHours": "8:30 AM - 1:30 PM",
      "district": { "id": "dist_cuid_kdy", "name": "Kandy" },
      "city": { "id": "city_cuid_katugastota", "name": "Katugastota" }
    }
  ],
  "remaining": [
    {
      "id": "clxxx003",
      "name": "Galle",
      "address": "Udugama Road, Bataduwa (Electricity Board opposite)",
      "phoneNumbers": ["0761413469", "0912229010"],
      "googleMapsUrl": null,
      "weekdayHours": "8:30 AM - 5:30 PM",
      "saturdayHours": "8:30 AM - 1:30 PM",
      "district": { "id": "dist_cuid_gll", "name": "Galle" },
      "city": { "id": "city_cuid_galletown", "name": "Galle Town" }
    }
  ]
}
```

**Grouping logic:**

| Group | Contents |
|---|---|
| `suggested` | Branches in the **same city** as the buyer's default delivery address |
| `others` | Branches in the **same district** but a different city |
| `remaining` | All other branches (different districts) |

If the buyer has no default address saved, `suggested` and `others` are empty and all active branches appear in `remaining`. Within each group, branches are sorted alphabetically by name.

**Pickup point fields:**

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | Branch name (e.g. `"Kandy"`, `"Colombo"`, `"Jaffna - Fulfilment"`) |
| `address` | `string` | Full street address |
| `phoneNumbers` | `string[]` | 1–4 contact numbers (cleaned, 10-digit format) |
| `googleMapsUrl` | `string \| null` | Direct Google Maps link to the branch |
| `weekdayHours` | `string` | Operating hours Mon–Fri — `"Mon - Fri: 8:30 AM - 5:30 PM"` for all branches |
| `saturdayHours` | `string` | Operating hours Saturday — `"Sat: 8:30 AM - 1:30 PM"` for all branches |
| `district` | `{ id, name }` | District the branch belongs to |
| `city` | `{ id, name }` | City the branch belongs to |

**Error Responses:**
- `401 Unauthorized` — missing or invalid JWT

---

## Frontend Integration Guide

### Real-time subtotal (no API call needed)

After loading the cart once via `GET /cart`, the frontend has all the data it needs:

```
shippingConfig = response.shippingConfig

selectedIds = Set of all cart item IDs (default: all selected)

recompute():
  subtotal = 0
  shipping = 0
  
  grouped = selectedItems.groupBy(item => item.product.seller.id)
  
  for each store group:
    storeSubtotal = sum(item.pricing.effectiveUnitPrice × item.quantity)
    totalWeight   = sum(item.packageWeight × item.quantity)
    extraKgs      = ceil(max(0, totalWeight - shippingConfig.baseWeightKg))
    storeFee      = shippingConfig.baseFee + extraKgs × shippingConfig.perKgFee
    
    subtotal += storeSubtotal
    shipping += storeFee
  
  grandTotal = subtotal + shipping
```

Re-run `recompute()` on every checkbox toggle or quantity change.

> **WHOLESALE_VARIABLE note:** `pricing.effectiveUnitPrice` on each cart item already reflects the combined-quantity tier. After a quantity change, call `GET /cart` to refresh before re-running `recompute()` — otherwise sibling variants still show stale unit prices.

### Quantity change flow

1. User taps + or −
2. Use `item.minimumQuantity` to clamp the − button:
   - `null` (retail) → minimum display quantity is `1`
   - number (wholesale) → minimum display quantity is `minimumQuantity`
   - For `WHOLESALE_VARIABLE`, track `pricing.combinedQuantity` — the combined total across variants must also stay ≥ `minimumQuantity`
3. Use `maximumQuantity` to clamp the + button — it already accounts for stock, seller purchase limit, and the platform cap:
   - `SINGLE` / `WHOLESALE_SINGLE` / `VARIABLE` → use `item.maximumQuantity`
   - `WHOLESALE_VARIABLE` → use `variants[].variant.maximumQuantity` per variant (item-level is `null`)
4. Frontend updates quantity optimistically (instant UI)
5. After 500ms debounce: `PATCH /cart/items/:itemId` with new quantity
6. On success: server returns updated item with recalculated `pricing` (important for wholesale tier changes)
7. On error: revert optimistic update, show error message

**WHOLESALE_VARIABLE caveat:** The `PATCH` response updates only the changed item. If the tier boundary changed, sibling variants of the same product now have a different unit price too — but their cart item objects are not included in the response. Call `GET /cart` after any `WHOLESALE_VARIABLE` quantity change to get the full updated state for all variants. The `pricing.combinedQuantity` field on the returned item tells you the new aggregate and can help the frontend decide whether to refresh.

### Add to cart flow by product type

| Product type | Endpoint | Body |
|---|---|---|
| `SINGLE` | `POST /cart/items` | `{ productId, quantity }` |
| `VARIABLE` | `POST /cart/items` | `{ productId, variantId, quantity }` |
| `WHOLESALE_SINGLE` | `POST /cart/items` | `{ productId, quantity }` |
| `WHOLESALE_VARIABLE` | `POST /cart/items/bulk` | `{ productId, variants: [{ variantId, quantity }] }` |

### Proceeding to checkout

1. User taps "Checkout" or "Buy Now"
2. Frontend calls `POST /cart/checkout/preview` with the selected item IDs
3. Server validates and returns authoritative totals
4. Show the preview to the user for final confirmation
5. On confirm: `POST /orders` (checkout confirm endpoint — not yet implemented)

---

## Schema

```prisma
model Cart {
  id        String     @id @default(cuid())
  userId    String     @unique
  user      User       @relation(...)
  items     CartItem[]
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt

  @@map("carts")
}

model CartItem {
  id        String   @id @default(cuid())
  cartId    String
  productId String
  variantId String?  // ProductVariant.id or WholesaleProductVariant.id — no FK, resolved by productType
  quantity  Int      @default(1)
  addedAt   DateTime @default(now())
  updatedAt DateTime @updatedAt

  cart    Cart    @relation(...)
  product Product @relation(...)

  @@unique([cartId, productId, variantId])
  @@index([cartId])
  @@index([productId])
  @@map("cart_items")
}
```

`variantId` has no database foreign key — it references either `ProductVariant` (for `VARIABLE` products) or `WholesaleProductVariant` (for `WHOLESALE_VARIABLE` products), resolved by the service based on `productType`.

The `@@unique([cartId, productId, variantId])` constraint prevents duplicate rows. Note: PostgreSQL treats `NULL` values as distinct in unique constraints, so duplicate SINGLE/WHOLESALE_SINGLE items (where variantId is NULL) are prevented by a manual `findFirst` check in the service before insert.

---

## File Structure

```
src/cart/
  dto/
    cart.dto.ts                  ← AddCartItemDto, UpdateCartItemDto, CheckoutPreviewDto,
                                    BulkAddCartItemsDto, BulkCartVariantDto,
                                    DeleteCartItemsDto, CheckoutUpdateQuantityDto
  services/
    cart.service.ts              ← all cart logic
  controllers/
    cart.controller.ts           ← all /cart/* endpoints
  cart.module.ts

src/pickup-points/
  services/
    pickup-points.service.ts     ← grouping logic (suggested / others / remaining)
  controllers/
    pickup-points.controller.ts  ← GET /pickup-points
  pickup-points.module.ts

prisma/seeds/
  seed-koombiyo-pickup-points.ts ← seeds all 100 Koombiyo branches; run once after schema push
```

**Koombiyo Pickup Points — seed & schema notes:**
- Model: `KoombiyoPickupPoint` (table `koombiyo_pickup_points`) — linked to `District` and `City` via FK
- 100 branches seeded covering all 26 districts of Sri Lanka (99 active, 1 inactive: KMB Galle)
- Cities not present in the original location seed are created automatically by the seeder via upsert
- Safe to re-run: all upserts match on the unique `name` field

---

## Cart Validation System

### Overview

When product/store state changes (holiday mode, stock, price, availability), the cart is kept in sync via a **3-layer system**:

| Layer | Mechanism | When it runs |
|---|---|---|
| 1 — Proactive | BullMQ `cart-validation` queue | Immediately when seller/admin changes product/store state |
| 2 — Quick check | On `GET /cart` | Lightweight pass using already-fetched product data |
| 3 — Final guard | On `POST /orders` | Full 7-scenario validation before placing order |

### The 7 Scenarios

| # | Trigger | Cart DB action | Buyer sees |
|---|---|---|---|
| 1 | `availability = false` or status ≠ APPROVED | `isHidden = true` (PRODUCT_UNAVAILABLE) | "Product unavailable, removed" |
| 2 | Store holiday mode enabled | `isHidden = true` (STORE_ON_HOLIDAY) | "Store on holiday, removed" |
| 3 | Stock = 0 (OUT_OF_STOCK status) | `isHidden = true` (OUT_OF_STOCK) | "Out of stock, removed" |
| 4 | 0 < stock < cart qty | `quantity` clamped to stock | "Quantity reduced to X" |
| 5 | Cart qty < MOQ | Flagged only, not removed | "Below min order qty" |
| 6 | Price increased | `snapshotPrice` updated | "Price increased from X to Y" |
| 7 | Price decreased | `snapshotPrice` updated | "Price decreased from X to Y" |

Soft-hidden items (`isHidden = true`) **auto-recover** when the condition clears — no buyer action needed.

### CartItem Schema Changes

```prisma
model CartItem {
  snapshotPrice Decimal?             // effective price when item was added
  isHidden      Boolean @default(false)
  hiddenReason  CartItemHiddenReason?
}

enum CartItemHiddenReason {
  PRODUCT_UNAVAILABLE
  STORE_ON_HOLIDAY
  OUT_OF_STOCK
  VARIANT_UNAVAILABLE
}
```

### CartValidationLog

All detected changes are written to `CartValidationLog` (table `cart_validation_logs`) so the buyer can review them via dedicated endpoints. Logs are per-cart and marked `isRead = false` until acknowledged.

### New Endpoints

#### `GET /cart`
Now returns two separate boolean flags so the frontend knows which tab/screen to highlight independently:

```json
{
  "hasAvailabilityChanges": true,
  "hasOrderChanges": false
}
```

`hasAvailabilityChanges: true` → show Product Availability tab/badge
`hasOrderChanges: true` → show Order Changes tab/badge
Both can be `true` simultaneously.

#### `GET /cart/changes`
Returns aggregated unread `CartValidationLog` for the buyer's cart. Frontend uses this to render the "Product Availability" and "Order Changes" screens.

**Response shape:**
```json
{
  "removed": {
    "unavailable":        [{ "cartItemId", "productTitle", "productImage" }],
    "holidayMode":        [{ "cartItemId", "productTitle", "storeName" }],
    "outOfStock":         [{ "cartItemId", "productTitle", "productImage" }],
    "variantUnavailable": [{ "cartItemId", "productTitle", "variantName" }]
  },
  "updated": {
    "quantityReduced": [{ "cartItemId", "productTitle", "previousQty": 8, "newQty": 6 }],
    "priceIncreased":  [{ "cartItemId", "productTitle", "previousPrice": 950000, "newPrice": 990000 }],
    "priceDecreased":  [{ "cartItemId", "productTitle", "previousPrice": 950000, "newPrice": 850000 }]
  },
  "flagged": {
    "belowMOQ": [{ "cartItemId", "productTitle", "currentQty": 3, "requiredMoq": 10 }]
  }
}
```
Returns `null` when there are no unread changes.

#### Acknowledge endpoints

| Endpoint | Marks as read |
|---|---|
| `POST /cart/changes/acknowledge` | Both screens at once |
| `POST /cart/changes/availability/acknowledge` | Product Availability only — Order Changes banner stays if order changes exist |
| `POST /cart/changes/order/acknowledge` | Order Changes only — Product Availability banner stays if availability changes exist |

All return **204 No Content**.

#### Clear endpoints

| Endpoint | Clears |
|---|---|
| `DELETE /cart/changes` | All logs (both screens) |
| `DELETE /cart/changes/availability` | Only `removed.*` — order changes stay |
| `DELETE /cart/changes/order` | Only `updated.*` + `flagged.*` — availability changes stay |

All return **204 No Content**. Clearing a section also marks the log `isRead: true` if no data remains in the other section.

### Order Placement — HTTP 422

When `POST /orders` is called and the cart validation guard detects any changes, the order is **not placed**. A `422 Unprocessable Entity` is returned with the full change payload:

```json
{
  "statusCode": 422,
  "error": "CART_UPDATED",
  "message": "Your cart has been updated. Please review before continuing.",
  "changes": { ... }
}
```

The DB is updated in the same call (items soft-hidden, quantities clamped, snapshots updated). The buyer calls `POST /orders` again after reviewing — the second call succeeds if nothing else changed.

### BullMQ Queue: `cart-validation`

Triggered by the following service methods:

| Service method | Job fired | Effect |
|---|---|---|
| `SellerAccountStoreService.activateHolidayMode()` | `store-holiday-enable` | Soft-hides all cart items from that store |
| `SellerAccountStoreService.deactivateHolidayMode()` | `store-holiday-disable` | Un-hides items |
| `SellerHolidayModeSchedulerService` (auto, 2 AM cron) | `store-holiday-enable` | Same as above, per seller |
| `SellerProductsService.toggleAvailability()` (deactivate) | `product-unavailable` | Soft-hides cart items for product |
| `SellerProductsService.toggleAvailability()` (activate) | `product-available` | Un-hides cart items |
| `SellerProductsService.deleteProduct()` | `product-hard-remove` | Hard-deletes cart items |
| `SellerProductsService.updatePrice()` | `price-changed` | Updates snapshotPrice + creates log |
| `SellerProductsService.updatePriceStock()` | `price-changed` | Same — covers combined price+stock endpoint |
| `ProductStockService.syncStockStatus()` (→ OUT_OF_STOCK) | `product-out-of-stock` | Soft-hides cart items |
| `ProductStockService.syncStockStatus()` (→ APPROVED) | `product-restocked` | Un-hides cart items |
| `SingleProductService.updateProduct()` (was APPROVED) | `product-unavailable` | Product goes PENDING for re-review — soft-hides cart items |
| `VariableProductService.updateProduct()` (was APPROVED) | `product-unavailable` | Same |
| `WholesaleSingleProductService.updateProduct()` (was APPROVED) | `product-unavailable` | Same |
| `WholesaleVariableProductService.updateProduct()` (was APPROVED) | `product-unavailable` | Same |
| `ProductManagementService.reviewProduct()` (REJECTED) | `product-unavailable` | Soft-hides cart items |
| `ProductManagementService.reviewProduct()` (APPROVED) | `product-available` | Un-hides cart items (covers re-review approval too) |
| `ProductManagementService.rejectForViolation()` | `product-hard-remove` | Hard-deletes cart items |
| `OfferCleanupService.clearSingleProductOffer()` | `price-changed` | Offer expired → price increase notified |
| `OfferCleanupService.clearVariantOffer()` | `price-changed` | Variant offer expired → price increase notified |

### File Map

```
src/cart/
  services/
    cart-validation.service.ts     ← shared validation logic + log management
    cart-cleanup.service.ts        ← @Cron 3 AM daily — deletes logs older than 7 days
    cart.service.ts                ← updated: getCart() + addItem() snapshotPrice
  processors/
    cart-validation.processor.ts  ← BullMQ WorkerHost (all 11 job types)
  controllers/
    cart.controller.ts            ← added: GET /cart/changes, POST/DELETE per-screen acknowledge/clear

src/orders/
  services/
    orders.service.ts             ← updated: placeOrder() final 422 guard
  orders.module.ts                ← imports CartModule

src/products/
  stock/
    product-stock.service.ts      ← enqueues out-of-stock / restocked jobs
    product-stock.module.ts       ← registers cart-validation queue
  seller-products/
    services/seller-products.service.ts  ← enqueues unavailable/available/delete/price jobs
    seller-products.module.ts           ← registers cart-validation queue

src/partner-account/.../store/
  services/seller-account-store.service.ts      ← enqueues holiday-enable/disable
  services/seller-holiday-mode-scheduler.service.ts  ← enqueues holiday-enable per seller
  seller-account-store.module.ts               ← registers cart-validation queue

src/admin/product-management/
  services/product-management.service.ts  ← enqueues hard-remove on violation, unavailable on reject, available on approve
  product-management.module.ts            ← registers cart-validation queue

src/marketplace/
  services/offer-cleanup.service.ts  ← enqueues price-changed when offer expires (single + variant)
  marketplace.module.ts              ← registers cart-validation queue

prisma/schema.prisma
  CartItem                ← added: snapshotPrice, isHidden, hiddenReason
  CartItemHiddenReason    ← new enum
  CartValidationLog       ← new model (cart_validation_logs)
  Cart                    ← added: validationLogs relation
```
- To re-seed: `npx ts-node prisma/seeds/seed-koombiyo-pickup-points.ts` (safe to run multiple times — uses upsert)
