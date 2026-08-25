# Internal API Documentation

Base URL: `http://localhost:3000`

> **Warning:** These endpoints have **no authentication**. They exist solely for development and QA testing. **Remove or protect them before production deployment.**

---

## Table of Contents

- [Simulate APIs](#simulate-apis) â€” `/internal/simulate` â€” advance order through courier states
- [Cleanup APIs](#cleanup-apis) â€” `/internal/cleanup` â€” wipe test data for a clean slate

---

## Simulate APIs

Prefix: `/internal/simulate`

These APIs simulate what Koombiyo's courier system would do in a real integration. They allow you to manually advance an order through courier-side status transitions without needing a live courier integration.

### Courier State Machine

#### Home Delivery Flow

```
READY_TO_SHIP
      â”‚
      â”‚  POST .../shipped
      ▼
   SHIPPED â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
      â”‚                                                     â”‚
      â”‚  POST .../in-transit       (optional, repeatable)  â”‚
      â”‚                                                     â”‚
      â”‚  POST .../out-for-delivery (attempt 1)             â”‚
      â”‚  POST .../delivery-failed  (attempt 1 failed)      â”‚
      â”‚  POST .../out-for-delivery (attempt 2)             â”‚
      â”‚  POST .../delivery-failed  (attempt 2 failed)      â”‚
      â”‚  POST .../out-for-delivery (attempt 3)             â”‚
      â”‚                                                     â”‚
      â”‚  POST .../delivery-failed  (attempt 3 failed)      â”‚
      â”‚                                                     ▼
      â”‚                                           DELIVERY_FAILED
      â”‚
      â”‚  POST .../delivered
      ▼
 DELIVERED
```

#### Pickup Point Flow

```
READY_TO_SHIP
      â”‚
      â”‚  POST .../shipped
      ▼
   SHIPPED
      â”‚
      â”‚  POST .../ready-for-pickup
      â”‚  POST .../not-collected     (if buyer misses pickup)
      â”‚
      â”‚  POST .../delivered         (when buyer collects)
      ▼
 DELIVERED
```

> The order stays in `SHIPPED` status throughout. Only failed attempt 3 (delivery) moves it to `DELIVERY_FAILED`.

---

## Endpoints

### 1. Mark as Shipped

Simulates the Koombiyo courier picking up the package from the seller.

**POST** `/internal/simulate/orders/:orderId/shipped`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `READY_TO_SHIP`

**Response 201:**

```json
{ "message": "Order clzship1 marked as SHIPPED" }
```

**Side effects:**
- Order status →’ `SHIPPED`
- Tracking event `SHIPPED`: `"[TEST] The order has been handed over to the courier"`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `READY_TO_SHIP` |
| 404 | Order not found |

---

### 2. Mark In Transit

Simulates the package passing through a logistics hub. Can be called multiple times to simulate multiple hub scans.

**POST** `/internal/simulate/orders/:orderId/in-transit`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED`

**Response 201:**

```json
{ "message": "In-transit event added for order clzship1" }
```

**Side effects:**
- Tracking event `IN_TRANSIT`: `"[TEST] The order is moving between logistics hubs"`
- Order status unchanged (stays `SHIPPED`)

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 404 | Order not found |

---

### 3. Mark as Out for Delivery

Simulates the courier dispatching the package for a delivery attempt. Auto-detects which attempt this is (1, 2, or 3) by counting prior attempt events.

**POST** `/internal/simulate/orders/:orderId/out-for-delivery`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED`

**Response 201:**

```json
{ "message": "Order clzship1 marked as out for delivery (attempt 1)" }
```

**Side effects (attempt 1):**
- Tracking event `OUT_FOR_DELIVERY`: `"[TEST] The order is on its way to the delivery address"`

**Side effects (attempt 2):**
- Tracking event `OUT_FOR_DELIVERY_ATTEMPT_2`: `"[TEST] Second delivery attempt â€” on its way to the delivery address again"`

**Side effects (attempt 3):**
- Tracking event `OUT_FOR_DELIVERY_ATTEMPT_3`: `"[TEST] Third and final delivery attempt â€” on its way to the delivery address"`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 400 | Maximum of 3 delivery attempts reached |
| 404 | Order not found |

---

### 4. Mark Delivery Failed

Simulates a failed delivery attempt. Auto-detects which attempt just failed. Attempts 1 and 2 reschedule; attempt 3 moves to `DELIVERY_FAILED`.

**POST** `/internal/simulate/orders/:orderId/delivery-failed`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED` and `out-for-delivery` must have been called first

**Response 201 (attempt 1 or 2 failed):**

```json
{ "message": "Order clzship1 delivery failed (attempt 1) â€” rescheduled" }
```

**Response 201 (attempt 3 failed):**

```json
{ "message": "Order clzship1 marked as DELIVERY_FAILED â€” returning to seller" }
```

**Side effects (attempt 1 failed):**
- Tracking event `DELIVERY_FAILED`: `"[TEST] Customer not reachable"`
- Tracking event `DELIVERY_RESCHEDULED`: `"[TEST] Delivery has been rescheduled for the next available slot"`
- Order stays `SHIPPED`

**Side effects (attempt 2 failed):**
- Tracking event `DELIVERY_FAILED`: `"[TEST] Customer not available at the address"`
- Tracking event `DELIVERY_RESCHEDULED`: `"[TEST] Delivery has been rescheduled for the next available slot"`
- Order stays `SHIPPED`

**Side effects (attempt 3 failed â€” final):**
- Tracking event `DELIVERY_FAILED`: `"[TEST] Incorrect or incomplete address"`
- Tracking event `RETURN_TO_SELLER`: `"[TEST] The order is returning due to failed delivery"`
- Order status →’ `DELIVERY_FAILED`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 400 | `out-for-delivery` not called before this |
| 404 | Order not found |

---

### 5. Mark as Ready for Pickup

Simulates the package arriving at a pickup point and being ready for collection. Used for pickup-point delivery mode orders.

**POST** `/internal/simulate/orders/:orderId/ready-for-pickup`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED`

**Response 201:**

```json
{ "message": "Order clzship1 marked as ready for pickup" }
```

**Side effects:**
- Tracking event `READY_FOR_PICKUP`: `"[TEST] The order is now ready to be collected from the pickup point"`
- Order status unchanged (stays `SHIPPED`)

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 404 | Order not found |

---

### 6. Mark as Not Collected

Simulates the buyer missing the pickup window. Requires `ready-for-pickup` to have been called first.

**POST** `/internal/simulate/orders/:orderId/not-collected`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED` and `ready-for-pickup` must have been called first

**Response 201:**

```json
{ "message": "Not-collected event added for order clzship1" }
```

**Side effects:**
- Tracking event `ORDER_NOT_COLLECTED`: `"[TEST] The pickup window was missed. Please contact support for assistance"`
- Order status unchanged (stays `SHIPPED`)

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 400 | `ready-for-pickup` not called before this |
| 404 | Order not found |

---

### 7. Mark as Delivered

Simulates a successful delivery.

**POST** `/internal/simulate/orders/:orderId/delivered`

**Auth:** None  
**Body:** None  
**Precondition:** Order must be `SHIPPED`

**Response 201:**

```json
{ "message": "Order clzship1 marked as DELIVERED" }
```

**Side effects:**
- Order status →’ `DELIVERED`
- `codCollected` →’ `true`
- Tracking event `DELIVERED`: `"[TEST] Package successfully delivered"`

**Errors:**

| Code | Reason |
|------|--------|
| 400 | Order is not `SHIPPED` |
| 404 | Order not found |

---

## Full Test Flows

### Happy path (home delivery)

```
1. Buyer places order            POST /orders
2. Seller confirms items         POST /partners/ecommerce/orders/:id/confirm
3. Seller marks ready            POST /partners/ecommerce/orders/:id/ready-to-ship
4. [TEST] Courier pickup         POST /internal/simulate/orders/:id/shipped
5. [TEST] Hub scan               POST /internal/simulate/orders/:id/in-transit     (optional)
6. [TEST] Out for delivery       POST /internal/simulate/orders/:id/out-for-delivery
7. [TEST] Delivered              POST /internal/simulate/orders/:id/delivered
```

### Multi-attempt delivery failure

```
4. [TEST] Courier pickup         POST .../shipped
5. [TEST] Attempt 1              POST .../out-for-delivery
6. [TEST] Attempt 1 fails        POST .../delivery-failed   →’ rescheduled
7. [TEST] Attempt 2              POST .../out-for-delivery
8. [TEST] Attempt 2 fails        POST .../delivery-failed   →’ rescheduled
9. [TEST] Attempt 3              POST .../out-for-delivery
10.[TEST] Attempt 3 fails        POST .../delivery-failed   →’ DELIVERY_FAILED
```

### Pickup point order

```
4. [TEST] Courier pickup         POST .../shipped
5. [TEST] Hub scan               POST .../in-transit          (optional)
6. [TEST] Ready for pickup       POST .../ready-for-pickup
7a.[TEST] Buyer collects         POST .../delivered
7b.[TEST] Buyer misses window    POST .../not-collected
```

---

## Tracking Events Reference

### All TrackingEventType values

| Event | Fired by | Description shown to user |
|-------|----------|---------------------------|
| `ORDER_PLACED` | System â€” order creation | "The order has been placed successfully and is awaiting seller confirmation" |
| `ORDER_PROCESSING` | System â€” seller confirms â‰¥1 item | "The seller has accepted the order and is preparing it for shipping" |
| `ORDER_REJECTED` | System â€” all items rejected (confirm or auto) | "This order has been rejected and will no longer be processed" |
| `ORDER_CANCELLED` | System â€” buyer cancels / all items cancelled | "This order has been cancelled and will no longer be processed" |
| `ORDER_EXPIRED` | Cron â€” 24h accept deadline or ship-by deadline passed | Accept: "The order has expired and been cancelled because it was not accepted within the required 24 hour period" / Ship: "The order has expired and been cancelled because it was not shipped within 2 business days" |
| `READY_TO_SHIP` | Seller â€” ready-to-ship action | "The order is packed and ready for courier pickup" |
| `SHIPPED` | Simulate `.../shipped` | "[TEST] The order has been handed over to the courier" |
| `IN_TRANSIT` | Simulate `.../in-transit` | "[TEST] The order is moving between logistics hubs" |
| `OUT_FOR_DELIVERY` | Simulate `.../out-for-delivery` (attempt 1) | "[TEST] The order is on its way to the delivery address" |
| `OUT_FOR_DELIVERY_ATTEMPT_2` | Simulate `.../out-for-delivery` (attempt 2) | "[TEST] Second delivery attempt â€” on its way to the delivery address again" |
| `OUT_FOR_DELIVERY_ATTEMPT_3` | Simulate `.../out-for-delivery` (attempt 3) | "[TEST] Third and final delivery attempt â€” on its way to the delivery address" |
| `DELIVERY_FAILED` | Simulate `.../delivery-failed` | Attempt 1: "Customer not reachable" / Attempt 2: "Customer not available at the address" / Attempt 3: "Incorrect or incomplete address" |
| `DELIVERY_RESCHEDULED` | Simulate `.../delivery-failed` (attempt 1 or 2) | "[TEST] Delivery has been rescheduled for the next available slot" |
| `RETURN_TO_SELLER` | Simulate `.../delivery-failed` (attempt 3) | "[TEST] The order is returning due to failed delivery" |
| `READY_FOR_PICKUP` | Simulate `.../ready-for-pickup` | "[TEST] The order is now ready to be collected from the pickup point" |
| `ORDER_NOT_COLLECTED` | Simulate `.../not-collected` | "[TEST] The pickup window was missed. Please contact support for assistance" |
| `DELIVERED` | Simulate `.../delivered` | "[TEST] Package successfully delivered" |

---

## Cleanup APIs

Prefix: `/internal/cleanup`

Scoped cleanup endpoints for QA â€” each targets a **specific buyer or seller**, never the whole platform. All operations are **irreversible**.

---

### 1. Cleanup Buyer Orders

Deletes all purchases placed by a specific buyer, along with every order, order item, and tracking event that belongs to those purchases — regardless of status.

**DELETE** `/internal/cleanup/buyer/:userId/orders`

**Auth:** None

**Response 200:**

```json
{
  “message”: “Orders for buyer cmxxx cleaned up successfully”,
  “deleted”: {
    “purchases”: 2,
    “orders”: 3,
    “orderItems”: 12,
    “trackingEvents”: 18
  }
}
```

**Errors:**

| Code | Reason |
|------|--------|
| 404 | User not found |

---

### 2. Cleanup Seller Orders

Deletes all orders belonging to a specific seller — regardless of status. The parent `Purchase` record is left intact (other sellers' orders within the same purchase are unaffected).

**DELETE** `/internal/cleanup/seller/:sellerId/orders`

**Auth:** None

**Response 200:**

```json
{
  "message": "Orders for seller cmyyy cleaned up successfully",
  "deleted": {
    "orders": 8,
    "orderItems": 20,
    "trackingEvents": 24
  }
}
```

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Seller not found |

---

### 3. Cleanup Seller Products

Deletes all products listed by a specific seller. Cascades to all sub-tables.

**DELETE** `/internal/cleanup/seller/:sellerId/products`

**Auth:** None

**Response 200:**

```json
{
  "message": "Products for seller cmyyy cleaned up successfully",
  "deleted": { "products": 15 }
}
```

> `MediaFile` records are **not** deleted â€” uploaded files remain in S3 and the media centre.

**Errors:**

| Code | Reason |
|------|--------|
| 404 | Seller not found |

---

## File Structure

```
src/
â””â”€â”€ internal/
    â”œâ”€â”€ controllers/
    â”‚   â”œâ”€â”€ simulate.controller.ts   → /internal/simulate prefix, no auth
    â”‚   â””â”€â”€ cleanup.controller.ts    → /internal/cleanup prefix, no auth
    â”œâ”€â”€ services/
    â”‚   â”œâ”€â”€ simulate.service.ts      → shipped / in-transit / out-for-delivery / delivery-failed / ready-for-pickup / not-collected / delivered
    â”‚   â””â”€â”€ cleanup.service.ts       → cleanupBuyerOrders / cleanupSellerOrders / cleanupSellerProducts
    â””â”€â”€ internal.module.ts
```

