# Koombiyo Delivery Integration

## Overview

Portal integrates with Koombiyo Delivery as the exclusive last-mile courier. The integration covers order creation, pickup scheduling, real-time status updates via webhook, return processing, and waybill printing.

---

## Architecture

```
Seller marks Ready to Ship
          ↓
POST /partners/ecommerce/orders/:id/ready-to-ship
   { vehicleType: "BIKE" | "THREE_WHEEL" | "LORRY" }
          ↓
[1] Validate seller address (district mapped to Koombiyo?)
[2] Check pickup cutoff for seller's district
    - Colombo districts (configurable): cutoff 3:00 PM
    - All other districts: cutoff 12:00 PM
    - Sundays: no pickup
    - If past cutoff → defer to next business day 9:00 AM Colombo
[3] Dequeue waybill from KoombiyoWaybill pool (atomic)
[4] POST Koombiyo /Addorders → registers order with barcode
[5] Order.status → READY_TO_SHIP + tracking event
[6] Enqueue BullMQ pickup job
    - If before cutoff: delay = KOOMBIYO_PICKUP_DEBOUNCE_MS (6s in your config)
    - If past cutoff: delay = ms until next business day 9:00 AM Colombo
          ↓
BullMQ pickup job fires
          ↓
[7] Defensive cutoff check (if past cutoff when job fires → reschedule)
[8] POST Koombiyo /Pickups → schedules rider
    Covers ALL pending shipments for this seller
          ↓
Rider arrives, scans barcodes
          ↓
Koombiyo webhook fires on every status change
POST /webhook/koombiyo
          ↓
[9] Update Order.status + create OrderTrackingEvent
    (store scanned weight + del_charge on KoombiyoOrder)
[10] On DELIVERED: mark COD collected, then (after txn commits)
     fire PayoutInitiationService.initiatePayout() → full payout pipeline
[11] On return: mark RETURNING → RETURNED, adjust payout
```

> **Delivered → Payout.** On status_id `6`/`15` the webhook commits the COD/status
> changes, then calls `PayoutInitiationService.initiatePayout(orderId)` (non-blocking,
> idempotent). This runs the full `PayoutCalculatorService` — commissions, card fee, and
> the **delivery weight-discrepancy adjustment** computed from `KoombiyoOrder.delCharge`
> (actual scanned charge) vs `Order.shippingFee` (fee quoted to the buyer). See
> [CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md](CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md) §3.
> The old inline bare-payout creation has been removed so real deliveries and the test
> simulate endpoint both produce identical, fully-calculated payouts.

---

## API Endpoints Added

### Seller

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/partners/ecommerce/orders/:id/ready-to-ship` | `{ vehicleType }` | Marks ready, registers with Koombiyo, transitions to SHIPPED |

### Webhook (public, called by Koombiyo)

| Method | Path | Description |
|---|---|---|
| `POST` | `/webhook/koombiyo` | Receives status updates from Koombiyo |

---

## Koombiyo Status → Our Status Map

| status_id | Koombiyo Status | Our OrderStatus | Our OrderEventType |
|---|---|---|---|
| 1 | Processing | SHIPPED | IN_TRANSIT |
| 2 | Collected by Koombiyo | SHIPPED | SHIPPED |
| 3 | Dispatch to Destination | SHIPPED | IN_TRANSIT |
| 4 | Received at Destination | SHIPPED | IN_TRANSIT |
| 5 | Out for Delivery | SHIPPED | OUT_FOR_DELIVERY |
| 6 | Delivered | DELIVERED | DELIVERED |
| 7 | Rescheduled | SHIPPED | DELIVERY_RESCHEDULED |
| 8 | Partially Delivered | SHIPPED | OUT_FOR_DELIVERY |
| 9 | Return to Client | RETURNING | RETURN_TO_SELLER |
| 10 | Failed to Deliver | DELIVERY_FAILED | DELIVERY_FAILED |
| 11 | Return to HO | RETURNING | RETURN_TO_SELLER |
| 12 | Different Destination | SHIPPED | IN_TRANSIT |
| 13 | Received at HO | SHIPPED | IN_TRANSIT |
| 14 | Received at Warehouse | SHIPPED | IN_TRANSIT |
| 15 | Client Received (pickup point) | DELIVERED | READY_FOR_PICKUP |
| 16 | Purchase by Koombiyo | SHIPPED | IN_TRANSIT |
| 17 | Delivered Not Confirmed | SHIPPED | OUT_FOR_DELIVERY |
| 19 | Partially Delivered Not Confirmed | SHIPPED | OUT_FOR_DELIVERY |
| 22 | Confirmed By Branch | SHIPPED | IN_TRANSIT |
| 23 | Hold | SHIPPED | IN_TRANSIT |
| 25 | Pending Different Destination | SHIPPED | IN_TRANSIT |
| 26 | On QC | SHIPPED | IN_TRANSIT |
| 29 | Picked | SHIPPED | SHIPPED |
| 30 | Exchange Collected | SHIPPED | IN_TRANSIT |
| 31 | Exchange Received | SHIPPED | IN_TRANSIT |
| 33 | On Investigation | SHIPPED | IN_TRANSIT |

### Mapping Notes

- **Return states (9, 11):** Only explicitly "return to client" and "return to HO" statuses trigger return-specific handling (payout adjustments, return deductions).
- **Internal warehouse states (13, 14, 16):** Treated as in-transit movement, not return flow. These are internal Koombiyo warehouse/HO operations, not customer-facing returns. Order remains in `SHIPPED` state.

---

## New Database Models

### KoombiyoWaybill
Pre-allocated barcodes from Koombiyo. Pool is replenished daily by `WaybillSyncCron`.

### KoombiyoOrder
Mirrors a Koombiyo order — links our `Order` to a `waybillNumber`, tracks raw status from webhook.

### KoombiyoPickupRequest
Records pickup requests submitted to Koombiyo. One request covers multiple orders per seller per day.

---

## New Schema Fields

| Model | Field | Purpose |
|---|---|---|
| `District` | `koombiyoId Int?` | Koombiyo district_id for Add Order API |
| `City` | `koombiyoId Int?` | Koombiyo city_id for Add Order API |
| `OrderStatus` | `RETURNING`, `RETURNED` | New statuses for return flow |
| `SellerAddressDetails` | `warehouseLatitude`, `warehouseLongitude` | GPS for pickup request |

---

## Environment Variables

```env
KOOMBIYO_API_KEY=kypNSxdhMRaFmWBGvTKB
KOOMBIYO_API_BASE_URL=https://application.koombiyodelivery.lk/api
KOOMBIYO_WAYBILL_POOL_MIN=20          # Refill when available < this
KOOMBIYO_WAYBILL_POOL_REFILL_LIMIT=50 # How many to fetch per refill
KOOMBIYO_PICKUP_DEBOUNCE_MS=900000    # 15 minutes in ms
KOOMBIYO_SEND_PICKUP_REQUEST=false    # Set true in production; false skips pickup API
KOOMBIYO_WEBHOOK_TOKEN=               # Bearer token to verify webhook (share with Koombiyo)
```

---

## Scheduled Jobs

| Job | Schedule | Purpose |
|---|---|---|
| `WaybillSyncCron` | Daily 6am | Refills waybill pool when low |
| `KoombiyoReturnCron` | Daily 2am | Polls return notes, marks RETURNED orders |
| `OrderExpiryCron` | Every minute | [1] Expires `PENDING` past 24h accept deadline; [2] Expires `PROCESSING` past ship-by deadline |
| BullMQ `koombiyo-pickup` | Debounced (your config) | Fires pickup request after seller marks ready |

---

## Location Sync

Run **once after deploy** to populate `District.koombiyoId` and `City.koombiyoId`:

```bash
npx ts-node prisma/seeds/seed-koombiyo-location-sync.ts
```

This calls Koombiyo's `/Districts` and `/Cities` APIs, matches to our DB records by name, and stores the Koombiyo IDs. Re-run if new districts/cities are added.

The seller must also set their warehouse **latitude** and **longitude** in their address details — required for the pickup request API.

---

## Testing Notes

- **No sandbox** — Koombiyo uses the live account only.
- Set `KOOMBIYO_SEND_PICKUP_REQUEST=false` during testing to skip actual pickup API calls (since pickup requests cannot be cancelled once created).
- Waybill pool: seed with `WaybillPoolService.refill()` or call the daily cron manually.
- Webhook: POST to `/webhook/koombiyo` with the payload format below.

### Webhook Payload Format (from Koombiyo)
```json
{
  "status_id": 2,
  "status": "Collected by Koombiyo",
  "waybill_id": "12345688",
  "weight": "0.5",
  "status_date": "2026-07-30 10:00:00",
  "del_charge": "350"
}
```

---

## Module Structure

```
src/logistics/koombiyo/
├── koombiyo.module.ts
├── constants/
│   ├── koombiyo-status.map.ts     ← status_id → OrderStatus/EventType
│   └── koombiyo-districts.map.ts  ← district name → Koombiyo ID
├── pickup/
│   ├── koombiyo-pickup-cutoff.service.ts ← cutoff logic + seller address validation
│   ├── koombiyo-pickup.service.ts        ← schedulePickup, executePickup
│   └── koombiyo-pickup.processor.ts      ← BullMQ job processor
├── dto/
│   └── webhook-payload.dto.ts
├── http/
│   └── koombiyo-http.service.ts   ← raw axios wrapper per endpoint
├── waybill/
│   ├── waybill-pool.service.ts    ← atomic dequeue/release
│   └── waybill-sync.cron.ts       ← daily 6am refill
├── orders/
│   └── koombiyo-order.service.ts  ← createOrder, cancelOrder, getPod
├── webhook/
│   ├── koombiyo-webhook.controller.ts ← POST /webhook/koombiyo
│   └── koombiyo-webhook.service.ts    ← status routing + handlers
├── returns/
│   ├── koombiyo-return.service.ts  ← syncReturns()
│   └── koombiyo-return.cron.ts     ← nightly 2am
└── sync/
    └── koombiyo-location-sync.service.ts ← district/city ID sync
```
