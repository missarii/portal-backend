# Order Flow Documentation

## Overview

An order in Portal goes through two layers:

| Model | What it is |
|---|---|
| **Purchase** | One checkout session by a buyer — contains delivery address, payment method, totals |
| **Order** | One seller's portion of that purchase — has its own status, items, tracking, payout |

A single Purchase can contain Orders from multiple sellers. Each seller manages their Order independently.

---

## Full Order Lifecycle

```
Buyer places purchase
        ↓
Per seller: Order created (PENDING)
        ↓
Seller confirms → PROCESSING
        ↓
Seller marks ready → SHIPPED (via Koombiyo)
        ↓
Koombiyo delivers
        ↓
DELIVERED → Payout created
```

---

## Phase 1 — Buyer Places Order

### `POST /purchases/place`
**Auth:** Buyer JWT  
**Body:**
```json
{
  "selectedCartItemIds": ["item_id_1", "item_id_2"],
  "deliveryMode": "HOME_DELIVERY",
  "deliveryAddressId": "addr_id",
  "paymentMethod": "CASH_ON_DELIVERY",
  "contactNumber": "0771234567"
}
```
Or for pickup point:
```json
{
  "selectedCartItemIds": ["item_id_1"],
  "deliveryMode": "PICKUP_POINT",
  "pickupPointId": "pp_id",
  "paymentMethod": "CARD",
  "contactNumber": "0771234567"
}
```

**What happens internally:**
1. Validates delivery address / pickup point belongs to this buyer
2. Runs cart validation — 7 scenarios (holiday mode, stock, price change, MOQ, offer expired, unavailable). If anything changed since buyer last viewed cart → returns `422 CART_UPDATED`, buyer must review via `GET /cart/changes` and retry
3. Resolves effective price per item (offer price, tier price for wholesale)
4. Groups items by seller → one `Order` per seller
5. Generates `Purchase` + `Order`(s) in a single DB transaction
6. Deducts stock per item
7. Creates first tracking event: `ORDER_PLACED`
8. Removes ordered items from cart

**Response:** Full purchase with all orders nested

---

## Phase 2 — Seller Views Their Orders

### `GET /partners/ecommerce/orders`
**Auth:** Seller JWT  
**Query params:** `status`, `search`, `dateFilter`, `sort`, `page`, `limit`

Lists all orders for this seller with status counts and pagination.

### `GET /partners/ecommerce/orders/:orderId`
**Auth:** Seller JWT

Full detail for a single order including items and tracking events.

---

## Phase 3 — Seller Confirms Order

### `POST /partners/ecommerce/orders/:orderId/confirm`
**Auth:** Seller JWT  
**Body:**
```json
{
  "items": [
    { "itemId": "item_id_1", "action": "ACCEPT" },
    { "itemId": "item_id_2", "action": "REJECT", "reason": "Out of stock" }
  ]
}
```

**Rules:**
- Order must be in `PENDING` status
- Every active item must have a decision (ACCEPT or REJECT)
- 24-hour window from order placement (`acceptDeadline`)

**Outcomes:**

| Decision | Order Status | Tracking Event |
|---|---|---|
| ≥ 1 ACCEPT | `PROCESSING` | `ORDER_PROCESSING` |
| All REJECT | `REJECTED` | `ORDER_REJECTED` |

- Rejected items: stock is restored automatically
- If all items rejected: order moves to `REJECTED` (terminal)

---

## Phase 4 — Seller Rejects Item (Optional, during PROCESSING)

### `PATCH /partners/ecommerce/orders/:orderId/items/:itemId/reject`
**Auth:** Seller JWT  
**Body:** `{ "reason": "Damaged" }`

**Rules:**
- Order must be in `PROCESSING`
- Item must be in `ACCEPTED` status
- Stock restored automatically
- If all items now rejected → order moves to `REJECTED`

---

## Phase 5 — Seller Marks Ready to Ship *(Koombiyo kicks in here)*

### `POST /partners/ecommerce/orders/:orderId/ready-to-ship`
**Auth:** Seller JWT  
**Body:**
```json
{ "vehicleType": "BIKE" }
```
`vehicleType` options: `BIKE` | `THREE_WHEEL` | `LORRY`

**What happens internally:**

```
Step 1: Validate seller address
        - Must have SellerAddressDetails
        - Warehouse/business district must have koombiyoId mapped
        - If missing → 400 error, seller must update address
        ↓
Step 2: Check pickup cutoff for seller's district (Colombo time)
        - Colombo districts (KOOMBIYO_COLOMBO_DISTRICTS): cutoff 3:00 PM
        - Other districts: cutoff 12:00 PM
        - Sundays: no pickup allowed
        - If past cutoff → pickup request is deferred to next business day 9:00 AM
        ↓
Step 3: Dequeue one waybill barcode from KoombiyoWaybill pool (atomic DB transaction)
        ↓
Step 4: POST https://application.koombiyodelivery.lk/api/Addorders/users
        Fields sent:
          - apikey
          - orderWaybillid    = waybill barcode from pool
          - orderNo           = Order.orderId (formatted: YYMMDD + 8-digit serial)
          - receiverName      = DeliveryAddress.contactName or PickupPoint.name
          - receiverStreet    = buyer delivery address or pickup branch address
          - receiverDistrict  = DeliveryAddress.district.koombiyoId or PickupPoint.district.koombiyoId
          - receiverCity      = DeliveryAddress.city.koombiyoId or PickupPoint.city.koombiyoId
          - receiverPhone     = Purchase.contactNumber + DeliveryAddress.contactNumber (comma-separated)
          - description       = product 3rd-level category name x quantity (comma-separated)
          - getCod            = Order.total (if COD) | 0 (if CARD)
        ↓
Step 5: On success → Order → READY_TO_SHIP + tracking event
        KoombiyoOrder record created in DB
        shipByDeadline = now + 3 days
        ↓
Step 6: Enqueue BullMQ pickup job
        - If before cutoff: delay = KOOMBIYO_PICKUP_DEBOUNCE_MS (6s in your config)
        - If past cutoff: delay = ms until next business day 9:00 AM Colombo
        jobId: koombiyo-pickup-{sellerId}-{YYYY-MM-DD}
        (re-debounces if seller ships more orders within the debounce window)
```

**On Koombiyo API failure:**
- Waybill returned to pool
- Order stays at `PROCESSING`
- Returns 502 — seller can retry

**On address validation failure:**
- Order stays at `PROCESSING`
- Returns 400 with message: "Seller has no address details..." or "Warehouse district is not mapped to Koombiyo..."

---

## Phase 6 — Pickup Request (Automatic, BullMQ)

### Cutoff-Aware Scheduling

The pickup request is scheduled based on the seller's district cutoff time:

| Seller District | Cutoff (Colombo Time) | Next Pickup If Past Cutoff |
|-----------------|----------------------|---------------------------|
| Colombo (configurable via `KOOMBIYO_COLOMBO_DISTRICTS`) | 3:00 PM | Next business day 9:00 AM |
| All other districts | 12:00 PM | Next business day 9:00 AM |
| Sunday (any district) | No pickup | Next business day 9:00 AM |

**What happens when job fires:**
1. Counts all Koombiyo orders for this seller with no pickup request yet
2. Loads seller's warehouse address (address + lat/lon)
3. **Defensive cutoff check:** If current Colombo time is past cutoff, reschedule instead of calling Koombiyo
4. Calls Koombiyo `/Pickups/users` API

**Koombiyo API called:**
```
POST https://application.koombiyodelivery.lk/api/Pickups/users
Fields:
  - vehicleType    = "Bike" | "Three wheel" | "Lorry"
  - pickup_address = seller warehouse address
  - latitude       = seller warehouse latitude
  - longitude      = seller warehouse longitude
  - phone          = seller warehouse contact number
  - qty            = count of pending orders
  - pickup_remark  = "Portal pickup — N parcel(s)"
```

5. Creates `KoombiyoPickupRequest` record
6. Links all covered orders to that pickup request

> **Note:** `KOOMBIYO_SEND_PICKUP_REQUEST=false` in `.env` skips the actual API call for testing (pickup requests cannot be cancelled once created). However, the cutoff logic still runs and logs the decision.

---

## Phase 7 — Koombiyo Webhook (Real-time status updates)

### `POST /webhook/koombiyo`
**Auth:** Bearer token (set `KOOMBIYO_WEBHOOK_TOKEN` in `.env`, share with Koombiyo)  
**Called by:** Koombiyo whenever the parcel status changes

**Payload from Koombiyo:**
```json
{
  "status_id": 6,
  "status": "Delivered",
  "waybill_id": "12345688",
  "weight": "0.5",
  "status_date": "2026-07-31 14:30:00",
  "del_charge": "350"
}
```

**Status ID → Our system mapping:**

| status_id | Koombiyo Status | Our OrderStatus | Tracking Event |
|---|---|---|---|
| 1 | Processing | SHIPPED | IN_TRANSIT |
| 2 | Collected by Koombiyo | SHIPPED | SHIPPED |
| 3 | Dispatch to Destination | SHIPPED | IN_TRANSIT |
| 4 | Received at Destination | SHIPPED | IN_TRANSIT |
| 5 | Out for Delivery | SHIPPED | OUT_FOR_DELIVERY |
| **6** | **Delivered** | **DELIVERED** | **DELIVERED** |
| 7 | Rescheduled | SHIPPED | DELIVERY_RESCHEDULED |
| 8 | Partially Delivered | SHIPPED | OUT_FOR_DELIVERY |
| 9 | Return to Client | RETURNING | RETURN_TO_SELLER |
| **10** | **Failed to Deliver** | **DELIVERY_FAILED** | **DELIVERY_FAILED** |
| 11 | Return to HO | RETURNING | RETURN_TO_SELLER |
| 13 | Received at HO | RETURNING | RETURN_TO_SELLER |
| 14 | Received at Warehouse | RETURNING | RETURN_TO_SELLER |
| 15 | Client Received (pickup) | DELIVERED | READY_FOR_PICKUP |
| 29 | Picked | SHIPPED | SHIPPED |

**On DELIVERED (status 6 or 15):**
- If COD: `Order.codCollected = true` → if all orders in purchase collected → `Purchase.paymentStatus = PAID`
- Creates `Payout` record (status: `PENDING`)

**On RETURNING (status 9, 11, 13, 14):**
- `Order.status = RETURNING`
- Existing payout flagged for return deduction

---

## Phase 8 — Return Processing (Nightly Cron, 2am)

**Koombiyo APIs called:**
```
POST /api/Returnnotes/users   → get list of return note IDs
POST /api/Returnitems/users   → get waybills in each note
POST /api/Returnreceive/users → acknowledge receipt of each parcel
```

**What happens per return:**
1. Matches waybill → our Order
2. Calls `/Returnreceive` to acknowledge
3. Order → `RETURNED`
4. Adds `RETURN_TO_SELLER` tracking event
5. Updates payout: `totalReturns = Order.total`

---

## Buyer Cancel Item

### `PATCH /purchases/items/:itemId/cancel`
**Auth:** Buyer JWT  
**Body:** `{ "reason": "Changed my mind" }`

**Rules:**
- Order must be `PENDING` or `PROCESSING` only
- Item must not already be cancelled/rejected
- Stock restored automatically
- Order totals recalculated
- If all items cancelled → Order → `CANCELLED`

---

## Order Status Lifecycle

```
                      ┌─────────────────┐
                      │     PENDING     │ ← Order created (acceptDeadline = 24h)
                      └────────┬────────┘
               ┌───────────────┴───────────────┐
               ▼                               ▼
       ┌──────────────┐                 ┌──────────────┐
       │  PROCESSING  │                 │   REJECTED   │ (all items rejected)
       └──────┬───────┘                 └──────────────┘
              │ (shipByDeadline = SELLER_SHIP_DAYS)
              │
       ┌──────┴───────┐
       │              │
 [1] Deadline passes   [2] Seller clicks Ready to Ship
       │              │
       ▼              ▼
 ┌──────────┐   ┌──────────────┐
 │  EXPIRED  │   │ READY_TO_SHIP│ ← stays here until Koombiyo picks up
 └──────────┘   └──────┬───────┘
                        │
               [3] Koombiyo picks up (webhook)
                        │
                        ▼
               ┌──────────────┐
               │   SHIPPED    │ ← Koombiyo webhook drives all states below
               └──────┬───────┘
             ┌────────┴─────────┬──────────────────────┐
             ▼                  ▼                      ▼
       ┌─────────┐   ┌──────────────────┐   ┌──────────────┐
       │DELIVERED│   │ DELIVERY_FAILED  │   │  RETURNING   │
       └────┬────┘   └──────────────────┘   └──────┬───────┘
            │    (Payout created)                   │
            │                                       ▼
            │                               ┌──────────────┐
            │                               │   RETURNED   │
            │                               └──────────────┘
            │
      (Payout → SCHEDULED → PROCESSING → PAID)

Also possible from PENDING/PROCESSING:
   CANCELLED  ← buyer cancels all items
   EXPIRED    ← [1] seller misses 24h accept deadline OR [2] seller misses ship-by deadline in PROCESSING
```

**Auto-expiry rules:**

| From Status | Condition | Result | Stock Restored? |
|-------------|-----------|--------|-----------------|
| `PENDING` | `acceptDeadline` (24h) passed | `EXPIRED` | Yes |
| `PROCESSING` | `shipByDeadline` (`SELLER_SHIP_DAYS`) passed | `EXPIRED` | Yes |
| `READY_TO_SHIP` | No auto-expiry | Stays `READY_TO_SHIP` until Koombiyo webhook | N/A |


---

## Waybill Pool Maintenance (Daily Cron, 6am)

Checks if available barcodes < `KOOMBIYO_WAYBILL_POOL_MIN` (default: 20).
If low, fetches up to `KOOMBIYO_WAYBILL_POOL_REFILL_LIMIT` (default: 50) from:
```
POST https://application.koombiyodelivery.lk/api/Waybils/users
```
Stores new barcodes in `KoombiyoWaybill` table.

---

## Key Environment Variables

```env
KOOMBIYO_API_KEY=                    # Koombiyo API key
KOOMBIYO_SEND_PICKUP_REQUEST=false   # true in production, false during testing
KOOMBIYO_WEBHOOK_TOKEN=              # Bearer token to verify incoming webhooks
KOOMBIYO_WAYBILL_POOL_MIN=20         # Minimum pool size before refill
KOOMBIYO_PICKUP_DEBOUNCE_MS=900000   # 15 min pickup debounce window
```

---

## Koombiyo APIs Used (Summary)

| Our Action | Koombiyo Endpoint |
|---|---|
| Pool refill (cron) | `POST /Waybils/users` |
| Create order (readyToShip) | `POST /Addorders/users` |
| Schedule pickup (BullMQ) | `POST /Pickups/users` |
| Cancel order (before pickup) | `POST /Orderclear/users` |
| Track order | `POST /Allorders/users` |
| Order history | `POST /Orderhistory/users` |
| Return notes (nightly cron) | `POST /Returnnotes/users` |
| Return items | `POST /Returnitems/users` |
| Acknowledge return | `POST /Returnreceive/users` |
| Print waybill label | `POST /pod/selected` |
| Location sync (one-time) | `POST /Districts/users`, `POST /Cities/users` |
