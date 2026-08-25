# Order API — Seller Documentation

Base URL: `http://localhost:3000`
Auth: Bearer JWT (seller token from `/partners/ecommerce/auth/login`)
Prefix: `/partners/ecommerce/orders`

A seller only ever sees their own **Orders** — never another seller's data. When a buyer places a purchase, it is split into one Order per seller involved.

---

## Table of Contents

1. [List My Orders](#1-list-my-orders)
2. [Get Order Detail](#2-get-order-detail)
3. [Confirm — Bulk Item Decisions (PENDING → PROCESSING)](#3-confirm--bulk-item-decisions-pending--processing)
4. [Reject an Item (PROCESSING only)](#4-reject-an-item-processing-only)
5. [Ready To Ship (PROCESSING → READY_TO_SHIP)](#5-ready-to-ship-processing--ready_to_ship)
6. [Get Waybill Label (Koombiyo Packing Slip)](#6-get-waybill-label-koombiyo-packing-slip)
7. [Get Packing Slip (Portal)](#7-get-packing-slip-portal)
8. [Get Dropoff Points](#8-get-dropoff-points)

> For courier simulation endpoints (shipped / delivered / delivery-failed) see **INTERNAL_API_DOCUMENTATION.md**.

---

## Seller Workflow Overview

```
Buyer places purchase
        │
        ▼
   ┌─────────┐  24 h countdown shown in UI
   │ PENDING │ ──────────────────────────────────────────────────────────────
   └────┬────┘                                                               │
        │                                                         (cron auto-expires)
   Seller reviews each item in UI                                            │
   (Accept / Reject buttons per item, no API call yet)                       ▼
        │                                                               ┌─────────┐
   Seller presses Confirm button                                        │ EXPIRED │
   POST .../confirm  { items: [{itemId, action, reason?}] }            └─────────┘
        │
   ┌────┴──────────────────────┐
   │ ≥1 ACCEPT             │ All REJECT
   ▼                       ▼
┌────────────┐        ┌──────────┐
│ PROCESSING │        │ REJECTED │
└─────┬──────┘        └──────────┘
      │
      │  Seller can still reject individual items here
      │  PATCH .../items/:itemId/reject
      │
      │  Seller presses Ready To Ship button
      │  POST .../ready-to-ship  (no body)
      ▼
┌──────────────┐
│ READY_TO_SHIP│  Koombiyo courier picks up
└──────────────┘
```

---

## 1. List My Orders

**GET** `/partners/ecommerce/orders`

**Headers:** `Authorization: Bearer <seller-token>`

**Query params:**

| Param | Type | Default | Notes |
|-------|------|---------|-------|
| `page` | number | 1 | |
| `limit` | number | 10 | |
| `status` | OrderStatus | — | Filter by Order status |
| `search` | string | — | Two-pass search: `orderId`, `trackingNumber`, and `purchaseId` are always exact substring match. `productName` and `variantName` use exact match first; if no results, falls back to trigram fuzzy match (handles typos). Input is trimmed automatically. |
| `sort` | SellerOrderSort | `DATE_NEWEST_FIRST` | Sort order (see Sort Reference) |
| `dateFilter` | SellerOrderDateFilter | — (Lifetime) | Preset date range filter (see Date Filter Reference) |
| `dateFrom` | ISO date string | — | Start date — only used when `dateFilter=CUSTOM` |
| `dateTo` | ISO date string | — | End date — only used when `dateFilter=CUSTOM` |

**Sort Reference (`sort` param):**

| Value | Description |
|-------|-------------|
| `date_newest_first` | Order date — newest first (default) |
| `date_oldest_first` | Order date — oldest first |
| `value_low_to_high` | Order value — low to high |
| `value_high_to_low` | Order value — high to low |

**Date Filter Reference (`dateFilter` param):**

| Value | Description |
|-------|-------------|
| `last_7_days` | Orders created in the last 7 days |
| `this_month` | Orders created in the current calendar month |
| `last_30_days` | Orders created in the last 30 days |
| `last_90_days` | Orders created in the last 90 days |
| `last_year` | Orders created in the last 365 days |
| `lifetime` | No date filter — all time (same as omitting the param) |
| `custom` | Use `dateFrom` and/or `dateTo` for a custom range (inclusive) |

**Response 200:**

```json
{
  "data": [
    {
      "id": "clzorder1",
      "orderId": "26072300000001",
      "trackingNumber": "26072300000001",
      "status": "PENDING",
      "statusDescription": "The order has been placed and is awaiting seller confirmation",
      "statusUpdatedAt": "2026-07-23T08:00:00.000Z",
      "estimatedDelivery": { "earliest": "2026-07-27", "latest": "2026-07-30" },
      "createdAt": "2026-07-23T08:00:00.000Z",
      "acceptDeadline": "2026-07-24T08:00:00.000Z",
      "shipByDeadline": null,
      "purchase": {
        "id": "clzpurchase1",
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
          "productId": "PORTAL-001",
          "productName": "USB-C Hub 7-in-1",
          "variant": null,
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
  ],
  "statusCounts": {
    "PENDING": 2,
    "PROCESSING": 1,
    "READY_TO_SHIP": 0,
    "SHIPPED": 0,
    "DELIVERED": 5,
    "REJECTED": 1,
    "EXPIRED": 0,
    "CANCELLED": 0,
    "DELIVERY_FAILED": 0
  },
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 3,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

> **Item filtering:** For active orders (`PENDING`, `PROCESSING`, `READY_TO_SHIP`, `SHIPPED`, `DELIVERED`), `items` contains only `PENDING` and `ACCEPTED` items. `subtotal`, `shippingFee`, and `total` are recomputed from visible items only. For terminal orders (`CANCELLED`, `EXPIRED`, `REJECTED`, `DELIVERY_FAILED`), all items and original stored totals are returned as-is.

---

## 2. Get Order Detail

**GET** `/partners/ecommerce/orders/:orderId`

**Headers:** `Authorization: Bearer <seller-token>`

**Response 200:** Full Order with items and tracking event history for the seller's fulfillment view.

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
    "id": "clzpurchase1",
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
      "quantity": 2,
      "unitPrice": 2500.00,
      "subtotal": 5000.00,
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
  "subtotal": 5000.00,
  "shippingFee": 110.00,
  "total": 5110.00,
  "cancelledBy": null,
  "cancellationNote": null
}
```

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Order not found or not owned by seller |

---

## 3. Confirm — Bulk Item Decisions (PENDING → PROCESSING)

Seller submits a decision for every item at once. The UI collects all Accept/Reject choices locally — this is the single API call when the seller presses the **Confirm** button.

- If **at least 1 item is ACCEPTED** → Order moves to `PROCESSING`
- If **all items are REJECTED** → Order moves to `REJECTED`

**POST** `/partners/ecommerce/orders/:orderId/confirm`

**Headers:** `Authorization: Bearer <seller-token>`

**Body:**

```json
{
  "items": [
    { "itemId": "clzitem1", "action": "ACCEPT" },
    { "itemId": "clzitem2", "action": "REJECT", "reason": "Out of stock at warehouse" },
    { "itemId": "clzitem3", "action": "ACCEPT" }
  ]
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `items` | array | Yes | Must include a decision for every non-cancelled item |
| `items[].itemId` | string | Yes | Must belong to this Order |
| `items[].action` | `ACCEPT` \| `REJECT` | Yes | |
| `items[].reason` | string | No | Only relevant when action is `REJECT` |

**Response 200 (≥1 ACCEPTED):**

```json
{
  "message": "Order confirmed — now in processing",
  "status": "PROCESSING"
}
```

**Response 200 (all REJECTED):**

```json
{
  "message": "All items rejected — order cancelled",
  "status": "REJECTED"
}
```

**Side effects:**
- Each ACCEPTED item → `OrderItemStatus.ACCEPTED`
- Each REJECTED item → `OrderItemStatus.REJECTED`, stock restored immediately
- ≥1 ACCEPTED → Order → `PROCESSING`, tracking event `ORDER_PROCESSING`
- All REJECTED → Order → `REJECTED`, tracking event `ORDER_REJECTED`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not in `PENDING` state |
| 400 | An itemId does not belong to this Order |
| 400 | Missing decision for one or more items |
| 404 | Order not found |

---

## 4. Reject an Item (PROCESSING only)

After the confirm step, seller can still reject an individual item that was previously accepted — for example, a last-minute stock issue discovered while packing.

**PATCH** `/partners/ecommerce/orders/:orderId/items/:itemId/reject`

**Headers:** `Authorization: Bearer <seller-token>`

**Body:**

```json
{
  "reason": "Item damaged during packing"
}
```

| Field | Type | Required |
|-------|------|----------|
| `reason` | string | No |

**Response 200:**

```json
{ "message": "Item rejected" }
```

**Side effects:**
- Item status → `REJECTED`, stock restored immediately
- Tracking event `ORDER_REJECTED` added if all remaining items are now rejected/cancelled
- If all items are now REJECTED/CANCELLED → Order status → `REJECTED`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not in `PROCESSING` state |
| 400 | Item is not in `ACCEPTED` state |
| 404 | Order or item not found |

---

## 5. Ready To Ship (PROCESSING → READY_TO_SHIP)

Called when the seller has physically packed the package and it is ready for Koombiyo courier pickup. Maps directly to the **Ready To Ship** button in the UI.

**POST** `/partners/ecommerce/orders/:orderId/ready-to-ship`

**Headers:** `Authorization: Bearer <seller-token>`

**Body:**
```json
{ "vehicleType": "BIKE" }
```
`vehicleType`: `BIKE` | `THREE_WHEEL` | `LORRY`

**Response 200:**

```json
{ "message": "Order registered with Koombiyo. Awaiting rider pickup." }
```

**What happens internally:**
1. Dequeues a waybill barcode from our pool
2. Calls Koombiyo Add Order API with delivery details
3. Order status → `READY_TO_SHIP`
4. `shipByDeadline` set to 3 days from now
5. Tracking event `READY_TO_SHIP` added
6. Enqueues debounced pickup request (fires 15 min after last call)

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not in `PROCESSING` state |
| 400 | No active items remaining to ship |
| 400 | No waybill barcodes available in pool |
| 502 | Koombiyo API call failed — order stays `PROCESSING`, seller can retry |
| 404 | Order not found |

---

## 6. Get Waybill Label (Koombiyo Packing Slip)

**GET** `/partners/ecommerce/orders/:orderId/waybill-label?format=A6`

Returns the Koombiyo-generated waybill label. Seller prints and pastes on the parcel before handing off to the Koombiyo rider.

**Headers:** `Authorization: Bearer <seller-token>`

**Query Params:**

| Param | Values | Default | Description |
|-------|--------|---------|-------------|
| `format` | `A6`, `POD`, `THERMAL`, `DOT` | `A6` | Label format for printing |

**Response 200:** Raw response from Koombiyo `/pod/selected` API (label data / URL)

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order not yet registered with Koombiyo (call ready-to-ship first) |
| 400 | Invalid format value |
| 404 | Order not found |

---

## 7. Get Packing Slip (Portal)

**GET** `/partners/ecommerce/orders/:orderId/packing-slip`

Returns a structured packing slip from Portal with full order details. Use this to render and print a slip to include inside or paste on the parcel. Available for any order status — waybill fields will be `null` before `ready-to-ship`.

**Headers:** `Authorization: Bearer <seller-token>`

**Response 200:**

```json
{
  "packingSlip": {
    "generatedAt": "2026-08-06T10:00:00.000Z",
    "parcelDescription": "Scrapbooking & Card Making Supplies & Gift Wrapping",

    "order": {
      "orderId": "26051100000001",
      "placedAt": "2026-05-11T08:30:00.000Z",
      "status": "READY_TO_SHIP"
    },

    "waybill": {
      "waybillNumber": "KY123456",
      "vehicleType": "BIKE"
    },

    "seller": {
      "storeName": "Tech World",
      "storeId": "PTS-LK-EC-00000001",
      "warehouseAddress": "No 5, Galle Road, Colombo",
      "warehousePhone": "771234567"
    },

    "buyer": {
      "name": "Nimal Silva",
      "contactNumber": "0712345678",
      "purchaseContactNumber": "0771234567",
      "deliveryAddress": "Level 5, World Trade Center, Colombo",
      "district": "Colombo",
      "city": "Fort",
      "deliveryMode": "HOME_DELIVERY"
    },

    "items": [
      {
        "productName": "Samsung Galaxy S24",
        "categoryName": "Smartphones",
        "variantName": "Black 256GB",
        "variantOptions": [
          { "levelName": "Color", "value": "Black" },
          { "levelName": "Storage", "value": "256GB" }
        ],
        "sku": "SAM-S24-BLK-256",
        "quantity": 1,
        "unitPrice": 250000.00,
        "subtotal": 250000.00,
        "imageUrl": "https://cdn.portal.lk/..."
      }
    ],

    "totals": {
      "subtotal": 250000.00,
      "shippingFee": 350.00,
      "total": 250350.00,
      "paymentMethod": "CASH_ON_DELIVERY",
      "codAmount": 250350.00
    }
  }
}
```

**Notes:**
- `waybill` is `null` before `ready-to-ship` is called
- `waybill.vehicleType` is `null` until the 15-min debounced pickup request fires
- `buyer.contactNumber` — from delivery address (person at drop location)
- `buyer.purchaseContactNumber` — from the purchase (who placed the order, may differ)
- `parcelDescription` — unique L3 category names of all items joined by ` & ` (e.g. `"Smartphones & Phone Cases"`); falls back to product names for legacy orders. Maps directly to the "Parcel Desc" field on the packing slip
- `categoryName` per item — product's L3 category at time of order; `null` for legacy orders placed before this field was added
- `codAmount` — amount Koombiyo rider must collect; `0` if payment method is `CARD`

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Order not found |

---

## Order Status Reference

| Status | Who / What sets it | Can seller still act? |
|--------|--------------------|-----------------------|
| `PENDING` | System (purchase placed) | Yes — press Confirm with bulk decisions |
| `PROCESSING` | `POST .../confirm` (≥1 accepted) | Yes — reject individual items, press Ready To Ship |
| `READY_TO_SHIP` | `POST .../ready-to-ship` | No |
| `SHIPPED` | Internal test API (see INTERNAL_API_DOCUMENTATION.md) | No |
| `DELIVERED` | Internal test API (see INTERNAL_API_DOCUMENTATION.md) | No |
| `REJECTED` | System (all items rejected) | No |
| `EXPIRED` | System cron (24 h deadline passed) | No |
| `CANCELLED` | System (all items buyer-cancelled) | No |
| `DELIVERY_FAILED` | Internal test API (see INTERNAL_API_DOCUMENTATION.md) | No |

## Item Status Reference

| Status | Means |
|--------|-------|
| `PENDING` | Awaiting seller decision |
| `ACCEPTED` | Seller accepted this item |
| `REJECTED` | Seller rejected (PENDING or PROCESSING phase) — stock restored |
| `CANCELLED` | Buyer cancelled — stock restored |

## Tracking Event Types

| Event | Triggered by |
|-------|-------------|
| `ORDER_PLACED` | System — purchase creation |
| `ORDER_PROCESSING` | System — all items decided, ≥1 accepted |
| `ORDER_REJECTED` | System — all items rejected |
| `ORDER_CANCELLED` | System — all items cancelled by buyer |
| `ORDER_EXPIRED` | Cron — 24 h deadline or ship-by deadline passed |
| `READY_TO_SHIP` | Seller confirm action |
| `SHIPPED` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `IN_TRANSIT` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `OUT_FOR_DELIVERY` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `OUT_FOR_DELIVERY_ATTEMPT_2` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `OUT_FOR_DELIVERY_ATTEMPT_3` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `DELIVERY_FAILED` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `DELIVERY_RESCHEDULED` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `DELIVERED` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `RETURN_TO_SELLER` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `READY_FOR_PICKUP` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |
| `ORDER_NOT_COLLECTED` | Internal test API — see INTERNAL_API_DOCUMENTATION.md |

---

## 6. Get Dropoff Points

Returns Koombiyo Delivery branch locations grouped by proximity to the seller's **warehouse address** (or business address if warehouse is same as business). The seller should drop off packed orders at the nearest branch for Koombiyo courier pickup.

**GET** `/partners/ecommerce/dropoff-points`

**Headers:** `Authorization: Bearer <seller-token>`

**Response 200:**

```json
{
  "suggested": [
    {
      "id": "clzpoint1",
      "name": "Colombo",
      "address": "No.255/2 Kirula Road Narahanpita Colombo 05",
      "phoneNumbers": ["0761413009", "0112186313"],
      "googleMapsUrl": null,
      "weekdayHours": "8:30 AM - 5:30 PM",
      "saturdayHours": "8:30 AM - 1:30 PM",
      "district": { "id": "dist_cuid_cmb", "name": "Colombo" },
      "city": { "id": "city_cuid_col05", "name": "Colombo 05" }
    }
  ],
  "others": [],
  "remaining": []
}
```

**Grouping logic** (based on seller's warehouse address, or business address if `isWarehouseSameAsBusiness = true`):

| Group | Which branches |
|-------|---------------|
| `suggested` | Branches in the **same city** as the seller's warehouse |
| `others` | Branches in the **same district** (Colombo + Colombo Suburbs treated as one metro area) |
| `remaining` | All other active branches |

If the seller has no address details set, all branches are returned under `remaining`.

---

## File Structure

```
src/
├── orders/
│   ├── dto/
│   │   ├── place-order.dto.ts
│   │   ├── cancel-item.dto.ts
│   │   └── list-orders.dto.ts
│   ├── services/
│   │   ├── orders.service.ts          ← place purchase, list, get, cancel item
│   │   └── order-id-generator.service.ts  ← purchaseId + orderId generation
│   ├── controllers/
│   │   └── orders.controller.ts       ← /purchases prefix, JwtAuthGuard
│   ├── cron/
│   │   └── order-expiry.cron.ts       ← runs every minute, expires overdue orders
│   └── orders.module.ts
├── seller-orders/
│   ├── dto/
│   │   ├── reject-item.dto.ts
│   │   ├── ready-to-ship.dto.ts
│   │   └── list-seller-orders.dto.ts
│   ├── services/
│   │   ├── seller-orders.service.ts         ← list, get, confirm, reject, ready-to-ship
│   │   └── seller-dropoff-points.service.ts ← dropoff point grouping by warehouse address
│   ├── controllers/
│   │   ├── seller-orders.controller.ts         ← /partners/ecommerce/orders prefix, SellerJwtAuthGuard
│   │   └── seller-dropoff-points.controller.ts ← /partners/ecommerce/dropoff-points prefix, SellerJwtAuthGuard
│   └── seller-orders.module.ts
```

> Internal simulate module file structure: see **INTERNAL_API_DOCUMENTATION.md**.
