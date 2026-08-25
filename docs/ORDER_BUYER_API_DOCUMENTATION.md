# Purchase API — Buyer Documentation

Base URL: `http://localhost:3000`
Auth: Bearer JWT (buyer token from `/auth/login`)

---

## Terminology

| Term | Meaning |
|------|---------|
| **Purchase** | A single checkout event by the buyer. One purchase can span multiple sellers and generates one Purchase ID (`P260723000001`). |
| **Order** | A per-seller fulfillment unit within a purchase. Each seller involved gets their own Order with its own Order ID (`26072300000001`). |
| **Order ID / Tracking Number** | Same value — `YYMMDD` + 8-digit zero-padded serial. |
| **Purchase ID** | `P` + `YYMMDD` + 6-digit zero-padded serial. |

---

## Table of Contents

1. [Place Purchase](#1-place-purchase)
2. [List My Orders](#2-list-my-orders)
3. [Get Purchase Detail](#3-get-purchase-detail)
4. [Get Order Detail](#4-get-order-detail)
5. [Cancel an Item](#5-cancel-an-item)

---

## Order Status Flow

```
                     ┌─────────┐
         Purchase    │ PENDING │  ← 24 h accept deadline
         placed  ──► │         │
                     └────┬────┘
              All items        All items
              decided,         rejected/
              ≥1 accepted      cancelled
                  │                │
                  ▼                ▼
           ┌────────────┐    ┌──────────┐
           │ PROCESSING │    │ REJECTED │
           └─────┬──────┘    └──────────┘
                 │ Seller confirms ready
                 ▼
         ┌──────────────┐
         │ READY_TO_SHIP│
         └──────┬───────┘
                │ Courier picks up
                ▼
           ┌─────────┐
           │ SHIPPED │
           └────┬────┘
       ┌────────┴─────────────┐
       ▼                      ▼
 ┌───────────┐   ┌────────────────┐
 │ DELIVERED │   │ DELIVERY_FAILED│
 └───────────┘   └────────────────┘

Also:
  PENDING / PROCESSING → CANCELLED  (all items buyer-cancelled)
  PENDING              → EXPIRED    (cron, 24 h deadline passed)
  READY_TO_SHIP        → EXPIRED    (cron, ship-by deadline passed)
```

### Item Status Flow

```
PENDING ──► ACCEPTED  (seller)
        ──► REJECTED  (seller — PENDING or PROCESSING phase)
        ──► CANCELLED (buyer — PENDING or PROCESSING phase)
```

---

## 1. Place Purchase

Creates a purchase from selected cart items. Deducts stock immediately. Creates one Order per seller involved.

**POST** `/purchases/place`

**Headers:** `Authorization: Bearer <token>`

**Body:**

```json
{
  "deliveryMode": "HOME_DELIVERY",
  "paymentMethod": "CASH_ON_DELIVERY",
  "deliveryAddressId": "clxxx...",
  "contactNumber": "0771234567",
  "selectedCartItemIds": ["cartitem1", "cartitem2"]
}
```

For pickup point delivery:

```json
{
  "deliveryMode": "PICKUP_POINT",
  "paymentMethod": "CASH_ON_DELIVERY",
  "pickupPointId": "clyyy...",
  "contactNumber": "0771234567",
  "selectedCartItemIds": ["cartitem1", "cartitem2"]
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `deliveryMode` | `HOME_DELIVERY` \| `PICKUP_POINT` | Yes | |
| `paymentMethod` | `CASH_ON_DELIVERY` \| `CARD` | Yes | CARD reserved for future |
| `deliveryAddressId` | string | If `HOME_DELIVERY` | Must belong to the buyer |
| `pickupPointId` | string | If `PICKUP_POINT` | Must be an active Koombiyo pickup point |
| `contactNumber` | string | Yes | Contact for delivery / courier |
| `selectedCartItemIds` | string[] | Yes | IDs of CartItems to check out |

**Response 201:**

```json
{
  "id": "clzpurchase1",
  "purchaseId": "P260723000001",
  "deliveryMode": "HOME_DELIVERY",
  "paymentMethod": "CASH_ON_DELIVERY",
  "paymentStatus": "PENDING",
  "contactNumber": "0771234567",
  "subtotal": 2500.00,
  "shippingTotal": 110.00,
  "grandTotal": 2610.00,
  "createdAt": "2026-07-23T08:00:00.000Z",
  "deliveryAddress": {
    "contactName": "Kamal Perera",
    "contactNumber": "0771234567",
    "addressLine1": "12, Galle Road",
    "addressLine2": null,
    "city": { "name": "Colombo 3" },
    "district": { "name": "Colombo" },
    "province": { "name": "Western" }
  },
  "pickupPoint": null,
  "orders": [
    {
      "id": "clzorder1",
      "orderId": "26072300000001",
      "trackingNumber": "26072300000001",
      "status": "PENDING",
      "statusDescription": "The order has been placed and is awaiting seller confirmation",
      "statusUpdatedAt": "2026-07-23T08:00:00.000Z",
      "estimatedDelivery": { "earliest": "2026-07-27", "latest": "2026-07-30" },
      "acceptDeadline": "2026-07-24T08:00:00.000Z",
      "shipByDeadline": null,
      "seller": {
        "id": "seller123",
        "store": { "storeName": "Tech Hub LK", "storeId": "S-001", "logo": null }
      },
      "items": [
        {
          "id": "clzitem1",
          "productId": "PORTAL-VAR-LK-0001234",
          "productName": "USB-C Hub 7-in-1",
          "variant": null,
          "freeItems": null,
          "sku": "SKU-001",
          "imageUrl": "https://...",
          "quantity": 1,
          "unitPrice": 2500.00,
          "subtotal": 2500.00,
          "packageWeight": 0.5,
          "status": "PENDING",
          "cancelledBy": null,
          "cancellationNote": null
        }
      ],
      "subtotal": 2500.00,
      "shippingFee": 110.00,
      "total": 2610.00,
      "cancelledBy": null,
      "cancellationNote": null
    }
  ]
}
```

**Errors:**

| Code | Reason |
|------|--------|
| 400 | `deliveryAddressId` missing for HOME_DELIVERY |
| 400 | `pickupPointId` missing for PICKUP_POINT |
| 400 | Cart item not found |
| 404 | Delivery address not owned by buyer |
| 404 | Pickup point not found or inactive |
| 422 | Cart has been updated since last review — re-check before retrying |

---

## 2. List My Orders

Returns a **flat list of Orders** — one row per seller per purchase. A purchase from 2 sellers produces 2 rows, each with the Purchase context embedded in the `purchase` field.

**GET** `/purchases`

**Headers:** `Authorization: Bearer <token>`

**Query params:**

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `page` | number | 1 | |
| `limit` | number | 10 | |
| `tab` | OrderTab | — (defaults to `ALL`) | Filter by logical tab (see Tab Reference) |
| `search` | string | — | Search by orderId, trackingNumber, purchaseId, or product name |

**Tab Reference (`tab` param):**

| Value | Order statuses included |
|-------|--------------------------|
| `ALL` | All statuses |
| `TO_SHIP` | `PENDING`, `PROCESSING`, `READY_TO_SHIP` |
| `TO_RECEIVE` | `SHIPPED` |
| `DELIVERED` | `DELIVERED` |
| `CANCELLED` | `REJECTED`, `EXPIRED`, `CANCELLED`, `DELIVERY_FAILED` |

**Response 200:**

```json
{
  "data": [
    {
      "id": "clzorder1",
      "orderId": "26072300000001",
      "trackingNumber": "26072300000001",
      "status": "PROCESSING",
      "statusDescription": "The seller has accepted the order and is preparing it for shipping",
      "statusUpdatedAt": "2026-07-23T12:00:00.000Z",
      "estimatedDelivery": { "earliest": "2026-07-27", "latest": "2026-07-30" },
      "acceptDeadline": "2026-07-24T08:00:00.000Z",
      "shipByDeadline": null,
      "seller": {
        "id": "seller123",
        "store": { "storeName": "Tech Hub LK", "storeId": "S-001", "logo": null }
      },
      "purchase": {
        "purchaseId": "P260723000001",
        "deliveryMode": "HOME_DELIVERY",
        "paymentMethod": "CASH_ON_DELIVERY",
        "paymentStatus": "PENDING",
        "contactNumber": "0771234567",
        "deliveryAddress": {
          "contactName": "Kamal Perera",
          "contactNumber": "0771234567",
          "addressLine1": "12, Galle Road",
          "addressLine2": null,
          "city": { "name": "Colombo 3" },
          "district": { "name": "Colombo" }
        },
        "pickupPoint": null
      },
      "items": [
        {
          "id": "clzitem1",
          "productId": "PORTAL-VAR-LK-0001234",
          "productName": "Samsung Galaxy S25 Ultra",
          "variant": {
            "id": "variant-cuid",
            "variantName": "Black, 512GB",
            "options": [
              { "levelName": "Color", "value": "Black" },
              { "levelName": "Storage", "value": "512GB" }
            ]
          },
          "freeItems": [{ "name": "Charger", "quantity": 1 }],
          "imageUrl": "https://...",
          "quantity": 2,
          "unitPrice": 2500.00,
          "subtotal": 5000.00,
          "packageWeight": 0.5,
          "status": "ACCEPTED"
        }
      ],
      "subtotal": 5000.00,
      "shippingFee": 110.00,
      "total": 5110.00,
      "cancelledBy": null,
      "cancellationNote": null
    }
  ],
  "tabCounts": {
    "all": 8,
    "toShip": 3,
    "toReceive": 1,
    "delivered": 2,
    "cancelled": 2
  },
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 4,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

> `pagination.total` is the count of **Orders** matching the active tab, not Purchases. A purchase from 2 sellers = 2 rows.

> **Item filtering:** For active orders (`PENDING`, `PROCESSING`, `READY_TO_SHIP`, `SHIPPED`), `items` shows only `PENDING` and `ACCEPTED` items, and `subtotal`/`shippingFee`/`total` are recomputed from those. For terminal orders (`CANCELLED`, `EXPIRED`, `REJECTED`, `DELIVERY_FAILED`, `DELIVERED`), all items and original stored totals are returned.

---

## 3. Get Purchase Detail

Returns the full Purchase — all of its Orders from every seller — along with delivery info and grand totals.

**GET** `/purchases/:purchaseId`

`:purchaseId` accepts the formatted Purchase ID (`P260723000001`), or the internal cuid.

**Headers:** `Authorization: Bearer <token>`

**Response 200:**

```json
{
  "id": "clzpurchase1",
  "purchaseId": "P260723000001",
  "deliveryMode": "HOME_DELIVERY",
  "paymentMethod": "CASH_ON_DELIVERY",
  "paymentStatus": "PENDING",
  "contactNumber": "0771234567",
  "subtotal": 5000.00,
  "shippingTotal": 220.00,
  "grandTotal": 5220.00,
  "createdAt": "2026-07-23T08:00:00.000Z",
  "deliveryAddress": {
    "contactName": "Kamal Perera",
    "contactNumber": "0771234567",
    "addressLine1": "12, Galle Road",
    "addressLine2": null,
    "city": { "name": "Colombo 3" },
    "district": { "name": "Colombo" },
    "province": { "name": "Western" }
  },
  "pickupPoint": null,
  "orders": [
    {
      "id": "clzorder1",
      "orderId": "26072300000001",
      "trackingNumber": "26072300000001",
      "status": "PROCESSING",
      "statusDescription": "The seller has accepted the order and is preparing it for shipping",
      "statusUpdatedAt": "2026-07-23T09:30:00.000Z",
      "estimatedDelivery": { "earliest": "2026-07-27", "latest": "2026-07-30" },
      "acceptDeadline": "2026-07-24T08:00:00.000Z",
      "shipByDeadline": null,
      "seller": { "id": "seller1", "store": { "storeName": "Tech Hub LK", "storeId": "S-001", "logo": null } },
      "items": [ { "..." : "..." } ],
      "subtotal": 2500.00,
      "shippingFee": 110.00,
      "total": 2610.00,
      "cancelledBy": null,
      "cancellationNote": null
    },
    {
      "id": "clzorder2",
      "orderId": "26072300000002",
      "trackingNumber": "26072300000002",
      "status": "PENDING",
      "seller": { "id": "seller2", "store": { "storeName": "Fashion LK", "storeId": "S-002", "logo": null } },
      "items": [ { "..." : "..." } ],
      "subtotal": 2500.00,
      "shippingFee": 110.00,
      "total": 2610.00
    }
  ]
}
```

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Purchase not found or does not belong to buyer |

---

## 4. Get Order Detail

Returns a single Order (per-seller) with its full item list and tracking timeline.

**GET** `/purchases/orders/:orderId`

`:orderId` accepts the formatted Order ID (`26072300000001`), or the internal cuid.

**Headers:** `Authorization: Bearer <token>`

**Response 200:**

```json
{
  "id": "clzorder1",
  "orderId": "26072300000001",
  "trackingNumber": "26072300000001",
  "status": "PROCESSING",
  "statusDescription": "The seller has accepted the order and is preparing it for shipping",
  "statusUpdatedAt": "2026-07-23T09:30:00.000Z",
  "estimatedDelivery": { "earliest": "2026-07-27", "latest": "2026-07-30" },
  "acceptDeadline": "2026-07-24T08:00:00.000Z",
  "shipByDeadline": null,
  "purchase": {
    "purchaseId": "P260723000001",
    "deliveryMode": "HOME_DELIVERY",
    "paymentMethod": "CASH_ON_DELIVERY",
    "paymentStatus": "PENDING",
    "contactNumber": "0771234567",
    "deliveryAddress": {
      "contactName": "Kamal Perera",
      "contactNumber": "0771234567",
      "addressLine1": "12, Galle Road",
      "addressLine2": null,
      "city": { "name": "Colombo 3" },
      "district": { "name": "Colombo" },
      "province": { "name": "Western" }
    },
    "pickupPoint": null
  },
  "seller": {
    "id": "seller123",
    "store": { "storeName": "Tech Hub LK", "storeId": "S-001", "logo": null }
  },
  "items": [
    {
      "id": "clzitem1",
      "productId": "PORTAL-VAR-LK-0001234",
      "productName": "Samsung Galaxy S25 Ultra",
      "variant": {
        "id": "variant-cuid",
        "variantName": "Black, 512GB",
        "options": [
          { "levelName": "Color", "value": "Black" },
          { "levelName": "Storage", "value": "512GB" }
        ]
      },
      "freeItems": [{ "name": "Charger", "quantity": 1 }],
      "sku": "SKU-VAR-001",
      "imageUrl": "https://...",
      "quantity": 1,
      "unitPrice": 219999.00,
      "subtotal": 219999.00,
      "packageWeight": 0.5,
      "status": "ACCEPTED",
      "cancelledBy": null,
      "cancellationNote": null
    }
  ],
  "trackingEvents": [
    {
      "id": "evt1",
      "eventType": "ORDER_PLACED",
      "description": "The order has been placed successfully and is awaiting seller confirmation",
      "happenedAt": "2026-07-23T08:00:00.000Z"
    },
    {
      "id": "evt2",
      "eventType": "ORDER_PROCESSING",
      "description": "The seller has accepted the order and is preparing it for shipping",
      "happenedAt": "2026-07-23T09:30:00.000Z"
    }
  ],
  "subtotal": 219999.00,
  "shippingFee": 110.00,
  "total": 220109.00,
  "cancelledBy": null,
  "cancellationNote": null
}
```

> Tracking events are ordered oldest-first (`happenedAt asc`) so the UI can render a timeline top-to-bottom.

> **`estimatedDelivery`** is computed in business days (Sundays excluded) from the Order's `createdAt`. Returns `null` for terminal statuses: `DELIVERED`, `CANCELLED`, `REJECTED`, `EXPIRED`, `DELIVERY_FAILED`.

> **Endpoint comparison:**

| | Get Purchase Detail | Get Order Detail |
|---|---|---|
| URL | `GET /purchases/:purchaseId` | `GET /purchases/orders/:orderId` |
| Returns | Whole purchase + all orders | One order with tracking timeline |
| Use case | Purchase summary / receipt page | Order tracking / detail page |

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Order not found or does not belong to buyer |

---

## 5. Cancel an Item

Buyer can cancel an individual item while the Order is **PENDING** or **PROCESSING**. After **READY_TO_SHIP** cancellation is not allowed.

**PATCH** `/purchases/items/:itemId/cancel`

**Headers:** `Authorization: Bearer <token>`

**Body:**

```json
{
  "reason": "Changed my mind"
}
```

| Field | Type | Required |
|-------|------|----------|
| `reason` | string | No |

**Response 200:**

```json
{
  "message": "Item cancelled successfully"
}
```

**Side effects:**
- Item status → `CANCELLED`, `cancellationNote` stored
- Stock restored immediately
- If all items in the Order become cancelled/rejected → Order status → `CANCELLED`, tracking event `ORDER_CANCELLED` added

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is READY_TO_SHIP or beyond — cancellation not allowed |
| 400 | Item already cancelled or rejected |
| 403 | Item does not belong to this buyer |
| 404 | Item not found |

---

## Order Status Reference

| Status | Description |
|--------|-------------|
| `PENDING` | Order placed — waiting for seller to accept/reject items (24 h deadline) |
| `PROCESSING` | Seller accepted ≥1 item and is preparing the shipment |
| `READY_TO_SHIP` | Package ready — waiting for courier pickup |
| `SHIPPED` | Courier picked up the package |
| `DELIVERED` | Package delivered successfully |
| `REJECTED` | Seller rejected all items |
| `EXPIRED` | Seller did not respond within 24 h, or did not ship within the required time |
| `CANCELLED` | All items cancelled by buyer |
| `DELIVERY_FAILED` | All 3 delivery attempts failed — package returned to seller |

## Item Status Reference

| Status | Description |
|--------|-------------|
| `PENDING` | Awaiting seller decision |
| `ACCEPTED` | Seller accepted this item |
| `REJECTED` | Seller rejected this item (stock restored) |
| `CANCELLED` | Buyer cancelled this item (stock restored) |

## Tracking Event Reference

Events appear inside `trackingEvents[]` on Order detail responses, ordered oldest-first.

| Event | Triggered by | Description shown to buyer |
|-------|-------------|---------------------------|
| `ORDER_PLACED` | System — purchase created | "The order has been placed successfully and is awaiting seller confirmation" |
| `ORDER_PROCESSING` | System — seller confirms ≥1 item | "The seller has accepted the order and is preparing it for shipping" |
| `ORDER_REJECTED` | System — all items rejected | "This order has been rejected and will no longer be processed" |
| `ORDER_CANCELLED` | System — buyer cancels all items | "This order has been cancelled and will no longer be processed" |
| `ORDER_EXPIRED` | Cron — deadline passed | Accept: expired without seller action. Ship: expired without shipping. |
| `READY_TO_SHIP` | Seller — ready-to-ship action | "The order is packed and ready for courier pickup" |
| `SHIPPED` | Courier / simulate | "[TEST] The order has been handed over to the courier" |
| `IN_TRANSIT` | Courier / simulate | "[TEST] The order is moving between logistics hubs" |
| `OUT_FOR_DELIVERY` | Courier / simulate (attempt 1) | "[TEST] The order is on its way to the delivery address" |
| `OUT_FOR_DELIVERY_ATTEMPT_2` | Courier / simulate (attempt 2) | "[TEST] Second delivery attempt — on its way again" |
| `OUT_FOR_DELIVERY_ATTEMPT_3` | Courier / simulate (attempt 3) | "[TEST] Third and final delivery attempt" |
| `DELIVERY_FAILED` | Courier / simulate | Per-attempt failure description |
| `DELIVERY_RESCHEDULED` | Courier / simulate (attempt 1 or 2) | "[TEST] Delivery has been rescheduled for the next available slot" |
| `DELIVERED` | Courier / simulate | "[TEST] Package successfully delivered" |
| `RETURN_TO_SELLER` | Courier / simulate (attempt 3 failed) | "[TEST] The order is returning due to failed delivery" |
| `READY_FOR_PICKUP` | Courier / simulate | "[TEST] The order is now ready to be collected from the pickup point" |
| `ORDER_NOT_COLLECTED` | Courier / simulate | "[TEST] The pickup window was missed. Please contact support for assistance" |

## ID Format Reference

| ID | Format | Example |
|----|--------|---------|
| Purchase ID | `P` + `YYMMDD` + 6-digit serial | `P260723000001` |
| Order ID / Tracking Number | `YYMMDD` + 8-digit serial | `26072300000001` |

Serials are continuous (no daily reset) and zero-padded.

## Delivery Mode Reference

| Mode | Description |
|------|-------------|
| `HOME_DELIVERY` | Delivered to buyer's saved address |
| `PICKUP_POINT` | Buyer picks up from Koombiyo pickup point |

## Payment Method Reference

| Method | Description |
|--------|-------------|
| `CASH_ON_DELIVERY` | Cash paid upon delivery (collected per Order by courier) |
| `CARD` | Card payment (reserved for future implementation) |
