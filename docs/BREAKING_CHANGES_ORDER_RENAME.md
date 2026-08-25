# Breaking Changes: Order / Purchase Rename (2026-07-29)

**Summary:** Major schema rename where `Order` (buyer checkout) → `Purchase`, `Shipment` (per-seller fulfillment) → `Order`. All related IDs, routes, and response fields updated accordingly.

---

## Table of Contents

1. [ID Format Changes](#id-format-changes)
2. [Buyer APIs](#buyer-apis)
3. [Seller APIs](#seller-apis)
4. [Buyer Account APIs](#buyer-account-apis)
5. [Seller Hub APIs](#seller-hub-apis)
6. [Internal & Simulate APIs](#internal--simulate-apis)
7. [Migration Checklist](#migration-checklist)

---

## ID Format Changes

| Concept | Old Format | New Format | Example |
|---------|-----------|-----------|---------|
| **Purchase ID** (buyer checkout event) | `YYMMDD+8digit` — called `orderNumber` | `P+YYMMDD+6digit` | `P260729000001` |
| **Order ID** (per-seller fulfillment) | `FDE-XXXXXXXX` — called `shipmentNumber` | `YYMMDD+8digit` | `26072900000001` |
| **Tracking Number** | `FDE-XXXXXXXX` (same as shipmentNumber) | Same as Order ID | `26072900000001` |

---

## Buyer APIs

### Route Changes

| Endpoint | Old Route | New Route |
|----------|-----------|-----------|
| Place order | `POST /orders` | `POST /purchases/place` |
| List purchases | `GET /orders` | `GET /purchases` |
| Get purchase detail | `GET /orders/shipments/:shipmentId` | `GET /purchases/:purchaseId` |
| Get order detail | `GET /orders/:orderId` | `GET /purchases/orders/:orderId` |
| Cancel item | `PATCH /orders/items/:itemId/cancel` | `PATCH /purchases/items/:itemId/cancel` |

---

### Response: `POST /purchases/place`

**What changed:** Returns full Purchase with all Orders inside. ID formats updated.

```json
{
  "OLD_orderNumber": "26051500000001",
  "OLD_shipments": [
    { "shipmentNumber": "FDE-00000001", "trackingNumber": "FDE-00000001" }
  ]
}
```

**→ becomes:**

```json
{
  "purchaseId": "P260515000001",
  "orders": [
    { "orderId": "26052300000001", "trackingNumber": "26052300000001" }
  ]
}
```

**Field mapping:**
| Old Field | New Field | Type | Example |
|-----------|-----------|------|---------|
| `orderNumber` | `purchaseId` | string | `P260515000001` |
| `shipments[].shipmentNumber` | REMOVED | — | — |
| `shipments[].orderId` | `orders[].orderId` | string | `26052300000001` |
| `shipments[].trackingNumber` | `orders[].trackingNumber` | string | `26052300000001` |
| `shipments` | `orders` | array | — |

---

### Response: `GET /purchases`

**What changed:** List items now have `purchase` object instead of `order`. Order ID is formatted. Tracking number matches order ID.

```json
{
  "data": [
    {
      "id": "...",
      "orderId": "<cuid>",  // OLD: internal ID
      "trackingNumber": "FDE-00000001",
      "order": {  // OLD: object name
        "orderNumber": "26051500000001"
      }
    }
  ]
}
```

**→ becomes:**

```json
{
  "data": [
    {
      "id": "...",
      "orderId": "26052300000001",  // NEW: formatted ID
      "trackingNumber": "26052300000001",  // NEW: matches orderId
      "purchase": {  // NEW: object name
        "purchaseId": "P260515000001"
      }
    }
  ]
}
```

**Field mapping:**
| Old Field | New Field | Type | Example |
|-----------|-----------|------|---------|
| `data[].orderId` | — (was internal cuid) | removed | — |
| `data[].orderId` (NEW) | `data[].orderId` | string | `26052300000001` |
| `data[].trackingNumber` | `data[].trackingNumber` | string | `26052300000001` |
| `data[].order` | `data[].purchase` | object | — |
| `data[].purchase.orderNumber` | REMOVED | — | — |
| `data[].purchase.purchaseId` | NEW | string | `P260515000001` |

---

### Response: `GET /purchases/:purchaseId`

**What changed:** Single purchase now returns all orders as array. No longer returns single order.

```json
{
  "id": "<cuid>",
  "shipmentNumber": "FDE-00000001",
  "order": { "orderNumber": "26051500000001" },
  "items": [...]
}
```

**→ becomes:**

```json
{
  "id": "<cuid>",
  "purchaseId": "P260515000001",
  "orders": [
    {
      "id": "<cuid>",
      "orderId": "26052300000001",
      "trackingNumber": "26052300000001",
      "items": [...]
    },
    {
      "id": "<cuid>",
      "orderId": "26052300000002",
      "trackingNumber": "26052300000002",
      "items": [...]
    }
  ]
}
```

**Field mapping:**
| Old Field | New Field | Type | Change |
|-----------|-----------|------|--------|
| `orderNumber` | REMOVED | — | — |
| `purchaseId` | NEW | string | `P260515000001` |
| `shipmentNumber` | REMOVED | — | — |
| `orders[]` (NEW) | — | array | Each old Shipment becomes an Order |
| `orders[].orderId` | NEW | string | `26052300000001` |
| `orders[].trackingNumber` | NEW | string | matches orderId |

---

### Response: `GET /purchases/orders/:orderId`

**What changed:** Single order now uses `purchase` instead of `order`. Order ID is formatted.

```json
{
  "id": "<cuid>",
  "shipmentNumber": "FDE-00000001",
  "trackingNumber": "FDE-00000001",
  "order": {
    "orderNumber": "26051500000001"
  }
}
```

**→ becomes:**

```json
{
  "id": "<cuid>",
  "orderId": "26052300000001",
  "trackingNumber": "26052300000001",
  "purchase": {
    "purchaseId": "P260515000001"
  }
}
```

**Field mapping:**
| Old Field | New Field | Type | Example |
|-----------|-----------|------|---------|
| `shipmentNumber` | REMOVED | — | — |
| `orderId` | `orderId` | string | `26052300000001` |
| `trackingNumber` | `trackingNumber` | string | `26052300000001` |
| `order` | `purchase` | object | — |
| `order.orderNumber` | REMOVED | — | — |
| `purchase.purchaseId` | NEW | string | `P260515000001` |

---

### Response: `PATCH /purchases/items/:itemId/cancel`

**What changed:** Route simplified (orderId not needed for authorization).

```
OLD: PATCH /orders/items/:itemId/cancel
NEW: PATCH /purchases/items/:itemId/cancel
```

Response body unchanged:
```json
{ "message": "Item cancelled successfully" }
```

---

## Seller APIs

### Routes

Route prefix unchanged, but **path parameters renamed**: `:shipmentId` → `:orderId`

| Endpoint | Old Route | New Route | Method |
|----------|-----------|-----------|--------|
| List orders | `/partners/ecommerce/orders` | `/partners/ecommerce/orders` | GET |
| Get order detail | `/partners/ecommerce/orders/:shipmentId` | `/partners/ecommerce/orders/:orderId` | GET |
| Confirm order | `/partners/ecommerce/orders/:shipmentId/confirm` | `/partners/ecommerce/orders/:orderId/confirm` | POST |
| Ready to ship | `/partners/ecommerce/orders/:shipmentId/ready-to-ship` | `/partners/ecommerce/orders/:orderId/ready-to-ship` | POST |
| Reject item | `/partners/ecommerce/orders/:shipmentId/items/:itemId/reject` | `/partners/ecommerce/orders/:orderId/items/:itemId/reject` | PATCH |

**Note:** The parameter is now a formatted **Order ID** (YYMMDD+8digit), not the old shipment internal cuid.

---

### Response: `GET /partners/ecommerce/orders`

**What changed:** Same as buyer list. `order` → `purchase`, Order ID formatted, tracking number updated.

```json
{
  "data": [
    {
      "id": "...",
      "orderId": "FDE-00000001",
      "trackingNumber": "FDE-00000001",
      "order": { "orderNumber": "26051500000001" }
    }
  ]
}
```

**→ becomes:**

```json
{
  "data": [
    {
      "id": "...",
      "orderId": "26052300000001",
      "trackingNumber": "26052300000001",
      "purchase": { "purchaseId": "P260515000001" }
    }
  ]
}
```

---

### Response: `GET /partners/ecommerce/orders/:orderId`

**What changed:** Single order detail — `order` → `purchase`, IDs formatted.

```json
{
  "id": "...",
  "shipmentNumber": "FDE-00000001",
  "trackingNumber": "FDE-00000001",
  "order": { "orderNumber": "26051500000001" }
}
```

**→ becomes:**

```json
{
  "id": "...",
  "orderId": "26052300000001",
  "trackingNumber": "26052300000001",
  "purchase": { "purchaseId": "P260515000001" }
}
```

---

### Response: `POST /partners/ecommerce/orders/:orderId/confirm` & `POST /partners/ecommerce/orders/:orderId/ready-to-ship`

**What changed:** Order data returned uses new ID format and `purchase` object.

All fields follow same mapping as above — `orderId` formatted, `purchase` instead of `order`.

---

### Response: `PATCH /partners/ecommerce/orders/:orderId/items/:itemId/reject`

**What changed:** Item rejection response updated with new ID format.

```json
{
  "OLD": {
    "id": "...",
    "status": "REJECTED",
    "order": { "shipmentNumber": "FDE-00000001" }
  }
}
```

**→ becomes:**

```json
{
  "id": "...",
  "status": "REJECTED",
  "order": { "orderId": "26052300000001", "trackingNumber": "26052300000001" }
}
```

**Field mapping:**
| Old Field | New Field | Type | Example |
|-----------|-----------|------|---------|
| `order.shipmentNumber` | REMOVED | — | — |
| `order.orderId` | NEW | string | `26052300000001` |
| `order.trackingNumber` | NEW | string | `26052300000001` |

---

### Response: Payout APIs

**What changed:** `shipmentNumber` field removed. Use `orderId` instead.

```json
{
  "shipmentNumber": "FDE-00000001",
  "shipmentId": "...",
  "status": "PENDING"
}
```

**→ becomes:**

```json
{
  "orderId": "26072900000001",
  "status": "PENDING"
}
```

---

## Buyer Account APIs

### Response: `GET /account/summary`

**What changed:** `recentOrders` array now includes both `orderId` and `purchaseId`. Order ID is formatted.

```json
{
  "profile": {
    "userId": "...",
    "fullName": "John Doe",
    "profilePictureUrl": null
  },
  "orderCounts": {
    "toShip": 2,
    "toReceive": 1,
    "delivered": 5
  },
  "recentOrders": [
    {
      "id": "<order-cuid>",
      "orderId": "FDE-00000001",
      "status": "SHIPPED",
      "statusLabel": "On the Way",
      "statusDescription": "...",
      "imageUrl": "...",
      "productName": "...",
      "createdAt": "2026-07-29T10:30:00Z"
    }
  ]
}
```

**→ becomes:**

```json
{
  "profile": {
    "userId": "...",
    "fullName": "John Doe",
    "profilePictureUrl": null
  },
  "orderCounts": {
    "toShip": 2,
    "toReceive": 1,
    "delivered": 5
  },
  "recentOrders": [
    {
      "id": "<order-cuid>",
      "orderId": "26072900000001",
      "purchaseId": "P260729000001",
      "status": "SHIPPED",
      "statusLabel": "On the Way",
      "statusDescription": "...",
      "imageUrl": "...",
      "productName": "...",
      "createdAt": "2026-07-29T10:30:00Z"
    }
  ]
}
```

**Field mapping:**
| Old Field | New Field | Type | Example |
|-----------|-----------|------|---------|
| `recentOrders[].orderId` | `recentOrders[].orderId` | string | `26072900000001` (was FDE-00000001) |
| `recentOrders[].purchaseId` | NEW | string | `P260729000001` |

---

### Response: `GET /auth/profile` (or user profile endpoint)

**What changed:** `recentOrders` array field names updated.

```json
{
  "recentOrders": [
    {
      "shipmentId": "<cuid>",
      "shipmentNumber": "FDE-00000001",
      "orderId": "<purchase-cuid>",
      "orderNumber": "26051500000001",
      "status": "SHIPPED",
      "statusDescription": "..."
    }
  ]
}
```

**→ becomes:**

```json
{
  "recentOrders": [
    {
      "id": "<order-cuid>",
      "orderId": "26072900000001",
      "purchaseId": "P260729000001",
      "status": "SHIPPED",
      "statusDescription": "..."
    }
  ]
}
```

**Field mapping:**
| Old Field | New Field | Type | Reason |
|-----------|-----------|------|--------|
| `shipmentId` | REMOVED | — | Now internal `id` |
| `shipmentNumber` | REMOVED | — | Redundant with orderId |
| `orderId` (was purchase cuid) | `id` | string | Now references order |
| `orderId` (NEW) | `orderId` | string | Formatted ID `26072900000001` |
| `orderNumber` | REMOVED | — | Use purchaseId instead |
| `purchaseId` | NEW | string | `P260729000001` |

---

### Response: Eligibility checks (Account deletion)

**What changed:** Blocking reason code updated.

```json
{
  "code": "ACTIVE_SHIPMENTS",
  "message": "You have 2 active shipment(s)..."
}
```

**→ becomes:**

```json
{
  "code": "ACTIVE_ORDERS",
  "message": "You have 2 active order(s)..."
}
```

---

## Seller Hub APIs

### Route & Response: `GET /partners/ecommerce/home`

**No breaking changes** — route and response shape unchanged. Internally uses `OrderStatus` enum instead of `ShipmentStatus`.

**orderSummary** remains the same:
```json
{
  "orderSummary": {
    "pending": 2,
    "processing": 1,
    "readyToShip": 0
  }
}
```

---

## Internal & Simulate APIs

### Simulate Routes

| Old Route | New Route |
|-----------|-----------|
| `POST /internal/simulate/shipments/:id/shipped` | `POST /internal/simulate/orders/:id/shipped` |
| `POST /internal/simulate/shipments/:id/in-transit` | `POST /internal/simulate/orders/:id/in-transit` |
| `POST /internal/simulate/shipments/:id/out-for-delivery` | `POST /internal/simulate/orders/:id/out-for-delivery` |
| `POST /internal/simulate/shipments/:id/delivery-failed` | `POST /internal/simulate/orders/:id/delivery-failed` |
| `POST /internal/simulate/shipments/:id/ready-for-pickup` | `POST /internal/simulate/orders/:id/ready-for-pickup` |
| `POST /internal/simulate/shipments/:id/not-collected` | `POST /internal/simulate/orders/:id/not-collected` |
| `POST /internal/simulate/shipments/:id/delivered` | `POST /internal/simulate/orders/:id/delivered` |

**Response body unchanged** — still returns status update messages.

---

### Cleanup Routes

| Old Route | New Route |
|-----------|-----------|
| `DELETE /internal/cleanup/seller/:id/shipments` | `DELETE /internal/cleanup/seller/:id/orders` |
| `DELETE /internal/cleanup/buyer/:id/shipments` | `DELETE /internal/cleanup/buyer/:id/orders` |

---

### Response: Cleanup Buyer

**What changed:** Response now includes `purchases` count.

```json
{
  "deleted": {
    "orders": 3,
    "shipments": 5,
    "shipmentItems": 12,
    "trackingEvents": 18
  }
}
```

**→ becomes:**

```json
{
  "deleted": {
    "purchases": 2,
    "orders": 3,
    "orderItems": 12,
    "trackingEvents": 18
  }
}
```

---

### Response: Cleanup Seller

**What changed:** Same as buyer — includes `purchases` and uses new table names.

```json
{
  "deleted": {
    "orders": 3,
    "shipments": 5,
    "shipmentItems": 12,
    "trackingEvents": 18
  }
}
```

**→ becomes:**

```json
{
  "deleted": {
    "purchases": 2,
    "orders": 3,
    "orderItems": 12,
    "trackingEvents": 18
  }
}
```

---

## Migration Checklist

- [ ] **Frontend:** Update all `/orders` route references to `/purchases` and `/purchases/orders/:orderId`
- [ ] **Frontend:** Update all display of shipmentNumber → remove or show orderId instead
- [ ] **Frontend:** Update all display of orderNumber → use purchaseId instead
- [ ] **Frontend:** Update order status labels — still valid (ShipmentStatus → OrderStatus, same values)
- [ ] **Frontend:** Update tracker/courier references from "FDE" format to YYMMDD+8digit format
- [ ] **API Consumers:** Update request body parsing — `shipments` array → `orders` array
- [ ] **API Consumers:** Update response parsing — `order` object → `purchase` object
- [ ] **Tests:** Update mock data and assertions to use new ID formats
- [ ] **Logging:** Update any logs that reference old field names
- [ ] **Database:** Run migration scripts (if on production, run before code deploy)

---

## Quick Reference: What Changed

| What | Old | New |
|------|-----|-----|
| Buyer checkout entity | `Order` | `Purchase` |
| Per-seller fulfillment entity | `Shipment` | `Order` |
| Buyer checkout ID | `orderNumber` (26051500000001) | `purchaseId` (P260515000001) |
| Fulfillment ID | `shipmentNumber` (FDE-00000001) | `orderId` (26072900000001) |
| Tracking number | `shipmentNumber` (FDE-00000001) | `orderId` (same as above) |
| Buyer route base | `/orders` | `/purchases` |
| Cleanup route (seller) | `/internal/cleanup/seller/:id/shipments` | `/internal/cleanup/seller/:id/orders` |
| Cleanup route (buyer) | `/internal/cleanup/buyer/:id/shipments` | `/internal/cleanup/buyer/:id/orders` |
| Eligibility block code | `ACTIVE_SHIPMENTS` | `ACTIVE_ORDERS` |
| Enum | `ShipmentStatus` | `OrderStatus` |
| Enum | `ShipmentItemStatus` | `OrderItemStatus` |
| Enum | `TrackingEventType` | `OrderEventType` |
