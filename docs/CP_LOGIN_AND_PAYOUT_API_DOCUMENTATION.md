# Payout System — API Documentation

Base URL: `http://localhost:3000`

This document covers the full seller payout system across **three actors**:

| Actor | Auth | Prefix |
|---|---|---|
| **Seller** (views own payouts) | `SellerJwtAuthGuard` | `/partners/ecommerce/payments/payouts` |
| **Control Panel** (processes payments) | `ControlPanelJwtAuthGuard` | `/control-panel/...` |
| **System** (auto-creates payouts) | — | triggered on order delivery |

---

## 1. Concept

- **One payout = one order.** When a order is delivered, the system creates exactly one `Payout` record for the seller of that order.
- The platform **drives all payments** — sellers never request withdrawals. The platform owner processes payments weekly (Thursdays) from the Control Panel.
- The Control Panel is a **separate portal** with its own users (`ControlPanelUser`) and JWT context — it is NOT the admin panel.

---

## 2. Status Lifecycle

```
Order DELIVERED
      │  (system creates Payout)
      ▼
   PENDING ──────────────────────────────► (5-day hold, BullMQ delayed job)
      │
      ▼  auto after PAYOUT_HOLD_DAYS (breakdown recalculated)
   SCHEDULED ◄───────────────────────────┐
      │  control panel: "Process payout"  │
      ▼  (bulk SCHEDULED → PROCESSING)    │
   PROCESSING ◄──────────────────────────┼── process-held (bypass re-queue)
      │  ◄── reschedule (rollback) ───────┤
      │  control panel: "Mark as paid"    │
      │  (upload payment proof)           │  requeue (skip wait)
      ├──────────────► PAID               │
      │                                   │
      └──────────────► ON_HOLD ───────────┘
                       (put on hold + reason)
```

### Statuses

The system tracks **5 statuses**, and **both the seller and the control panel see all 5** (no collapsing):

| `PayoutStatus` | Meaning | Badge |
|---|---|---|
| `PENDING` | Delivered, within hold window | Blue |
| `SCHEDULED` | Hold elapsed, ready to process | Blue |
| `PROCESSING` | Being paid by the platform | Purple |
| `PAID` | Payment recorded | Green |
| `ON_HOLD` | Under review | Orange |

### Status transition triggers

| Trigger | Transition | Actor |
|---|---|---|
| Order delivered | _(none)_ → `PENDING` | System |
| Hold period elapses | `PENDING` → `SCHEDULED` | System (BullMQ) |
| "Process payout" | `SCHEDULED` → `PROCESSING` | Control Panel |
| "Process held" | `ON_HOLD` → `PROCESSING` (bypasses re-queue) | Control Panel |
| "Reschedule" | `PROCESSING` → `SCHEDULED` (rollback, reason required) | Control Panel |
| "Mark as paid" + proof | `PROCESSING` → `PAID` | Control Panel |
| "Put on hold" + reason | `SCHEDULED`/`PROCESSING` → `ON_HOLD` | Control Panel |
| "Re-queue" | `ON_HOLD` → `SCHEDULED` | Control Panel |
| "Set status" (manual) | any → any | Control Panel |

---

## 3. The Payout Calculation

Computed at `PENDING` creation, **recalculated** when advancing to `SCHEDULED` (so returns during the hold window are captured):

```
orderAmount   = Σ (item.subtotal) for non-cancelled order items
discounts     = seller-funded promotions / coupons          (empty until promo system built)
commissions   = per L3 category: Σ(categoryItems.subtotal) × categoryRate
cardFee       = orderAmount × CARD_PAYMENT_FEE_RATE          (CARD orders only)
returns       = refunded items in return window             (empty until returns system built)
penalties     = cancellations, fines                        (empty until penalties system built)
adjustments   = delivery weight-discrepancy correction      (see below — from Koombiyo scanned weight)

netAmount (seller earnings) = orderAmount − discounts − commissions − cardFee
                                          − returns − penalties − adjustments

platformProfit = commissions only   (payment handling + logistics are EXCLUDED from profit)
```

### Delivery weight-discrepancy adjustment

The buyer is quoted a delivery fee at checkout (`Order.shippingFee`) derived from the
**seller-declared package weight** in the listing. Koombiyo later charges the platform
based on the **actual scanned weight** of the parcel, reported through the delivery
webhook and stored on `KoombiyoOrder.weight` / `KoombiyoOrder.delCharge`.

```
weightAdjustment = actualDeliveryCharge (KoombiyoOrder.delCharge) − quotedDeliveryFee (Order.shippingFee)
```

| Case | Meaning | Effect on payout |
|---|---|---|
| `actual > quoted` | Seller **under-declared** weight → platform absorbs the extra courier cost | Shortfall deducted from seller as an `adjustments` line (`type: WEIGHT_DISCREPANCY`) |
| `actual ≤ quoted` | Seller **over-declared** (or exact) → platform keeps the surplus as delivery margin | **No adjustment** — seller unaffected |

Example: product 1,000 + quoted delivery 425 (declared < 1 kg). Rider scans 1.2 kg,
Koombiyo charges 525. Adjustment = `525 − 425 = 100`, deducted from the seller. If the
parcel had scanned *lighter* than declared, no line is created and the platform simply
retains the delivery surplus.

The adjustment line shape:
```json
{
  "type": "WEIGHT_DISCREPANCY",
  "label": "Delivery weight adjustment",
  "actualWeightKg": 1.2,
  "quotedDeliveryFee": 425,
  "actualDeliveryCharge": 525,
  "amount": 100
}
```

Because the payout **recalculates** at the `PENDING → SCHEDULED` hold, the final scanned
weight is captured even if the courier reports it slightly after the delivered event.

> **Commission is per-category.** A single order with items from Smart Phones (2.5%), Tablets (4%) and MacBook (3.5%) produces three commission lines, each calculated on that category's item subtotal.

---

## 4. Data Models

### `Payout`
| Field | Notes |
|---|---|
| `id` | cuid |
| `orderId` | unique — one payout per order |
| `sellerId` | FK → SellerAccount |
| `grossAmount`, `totalDiscounts`, `totalCommissions`, `cardFeeAmount`, `totalReturns`, `totalPenalties`, `totalAdjustments`, `netAmount` | Decimal(15,2) |
| `platformProfit` | commissions only |
| `status` | `PayoutStatus` enum |
| `orderPlacedAt`, `scheduledAt`, `processingAt`, `paidAt`, `onHoldAt` | timeline milestones |
| `onHoldReason` | set when held |
| `bankName`, `branchName`, `accountHolderName`, `accountNumber` | bank snapshot captured at PROCESSING |
| `paymentRecordId` | FK → PaymentRecord (set when PAID) |

### `PayoutBreakdown` (1-to-1 with Payout)
Section totals + JSON line-item arrays: `items`, `discounts`, `commissions`, `cardFee`, `returns`, `penalties`, `adjustments`.

### `PaymentRecord` — a recorded payment
| Field | Notes |
|---|---|
| `reference` | `PAY-EC-LK-{YYMMDD}-{NNNN}` — uniform across all types (prefix does NOT encode the type) |
| `type` | `ORDER` \| `SELLER` \| `BATCH` \| `BULK` — **derived from the selection** |
| `totalAmount`, `sellerCount`, `payoutCount` | summary |
| `documentUrl` | S3 key of the uploaded bank slip / receipt (returned as signed URL on detail) |
| `documentName`, `documentSize` | original file metadata |
| `recordedByUserId` | control panel user |

#### Payout Types (auto-derived)
The `type` is computed from the set of payouts being paid together — the operator never picks it:

| Sellers | Orders (payout IDs) | Type |
|---|---|---|
| 1 | 1 | `ORDER` |
| 1 | many | `SELLER` |
| many | 1 each (`orders == sellers`) | `BATCH` |
| many | many (`orders > sellers`) | `BULK` |

### `PayoutStatusLog` — audit trail
Every status change: `fromStatus`, `toStatus`, `changedBy` (control panel userId or `"SYSTEM"`), `reason`, `createdAt`.

### `ControlPanelUser`
| Field | Notes |
|---|---|
| `userId` | `CP-LK-XXXXXXXX` |
| `email`, `fullName`, `passwordHash`, `salt` | SHA-256 + salt (same scheme as admin) |

> Control panel users have **no roles** — all authenticated control panel users have equal access. Authorization is authentication-only.

---

## 5. Control Panel — Auth Endpoints

### Login
**POST** `/control-panel/auth/login`
```json
{ "email": "owner@portal.lk", "password": "Owner@Portal26" }
```
**200:**
```json
{
  "token": "<jwt>",
  "user": { "id": "...", "userId": "CP-LK-XXXX", "email": "owner@portal.lk", "fullName": "Platform Owner" }
}
```

### Profile
**GET** `/control-panel/auth/me` — `Authorization: Bearer <cp-token>`

### Change Password
**PATCH** `/control-panel/auth/password`
```json
{ "currentPassword": "...", "newPassword": "..." }
```

---

## 6. Control Panel — Payout Endpoints

All require `Authorization: Bearer <cp-token>`. No role restrictions — any authenticated control panel user can call every endpoint.

### 6.1 Summary cards
**GET** `/control-panel/payouts/summary`
```json
{
  "pending":    { "count": 12, "amount": 3820000, "label": "12 awaiting schedule" },
  "scheduled":  { "count": 9,  "amount": 12400000, "label": "9 ready to process" },
  "processing": { "count": 4,  "amount": 2150000, "label": "4 in progress" },
  "paid":       { "count": 18, "amount": 48255000 },
  "onHold":     { "count": 5,  "amount": 975000, "label": "5 under review" }
}
```

### 6.2 List payouts
**GET** `/control-panel/payouts`

| Query | Notes |
|---|---|
| `status` | `PENDING`/`SCHEDULED`/`PROCESSING`/`PAID`/`ON_HOLD` |
| `search` | order ID or seller store name |
| `sort` | `HIGHEST_VALUE` (default) / `LOWEST_VALUE` / `NEWEST` / `OLDEST` |
| `page`, `limit` | pagination (limit max 100) |
| `period` | Named date preset: `last7days` / `thisMonth` / `last30days` / `last90days` / `lastYear` / `lifetime` / `custom` |
| `dateFrom`, `dateTo` | ISO dates — used when `period=custom` (or when `period` is omitted) |
| `groupBy` | `seller` — return seller groups instead of a flat list |
| `sellerId` | filter to one seller — used to lazy-load a group's orders on expand |

**Date filtering — how `period` and `dateFrom`/`dateTo` interact** (matches the date dropdown in the payouts screen):

| `period` | Effect |
|---|---|
| `last7days` / `thisMonth` / `last30days` / `last90days` / `lastYear` | Backend computes the `[from, to]` window on `payout.updatedAt` (last activity); `dateFrom`/`dateTo` are ignored |
| `lifetime` | No date filter applied |
| `custom` | Uses `dateFrom` / `dateTo` (both `YYYY-MM-DD`; `dateTo` is **inclusive to the end of that day**) |
| _(omitted)_ | Falls back to raw `dateFrom` / `dateTo` if provided (backward compatible) |

The same `period` param applies to **grouped mode** (`?groupBy=seller`) and to the **CSV export** (§6.2a), since they share the filter.

> The list `date` field, the `NEWEST`/`OLDEST` sort, and the date filter all use `payout.updatedAt` (last-activity date) — so a row's displayed date always falls inside the filter window. Note `updatedAt` advances on every status change and on the SCHEDULED-hold recalc, so a payout reflects its most recent activity, not its creation date.

**Flat mode** (default) — `"grouped": false`:
```json
{
  "grouped": false,
  "data": [
    {
      "id": "...",
      "orderId": "24123110000053",
      "storeName": "Dialog Axiata",
      "itemCount": 1,
      "date": "2026-08-14T19:40:00.000Z",
      "status": "SCHEDULED",
      "totalEarnings": 255999.00,
      "platformProfit": 8960.00
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 48, "pages": 3 }
}
```

**Grouped mode** — `?groupBy=seller` — paginated **by seller**, aggregates only:
```json
{
  "grouped": true,
  "data": [
    {
      "sellerId": "...",
      "storeName": "Singhagiri Private Limited Liability Company",
      "orderCount": 100,
      "totalItems": 2580,
      "totalEarnings": 999999.00,
      "totalPlatformProfit": 999999.00
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 100, "pages": 5 }
}
```
To expand a seller and load its individual orders, call the flat list with the seller filter:
`GET /control-panel/payouts?sellerId={sellerId}&status=PROCESSING`.

### 6.2a Export CSV
**GET** `/control-panel/payouts/export`

Same query filters as the list (`status`, `search`, `sort`, `period`, `dateFrom`, `dateTo`, `sellerId`). Returns a `text/csv` download (`Content-Disposition: attachment`) with columns: Tracking No, Seller Name, Items, Date, Status, Total Earnings, Platform Profit. Capped at 10,000 rows.

### 6.3 Payout detail
**GET** `/control-panel/payouts/:payoutId`

Returns full breakdown, platform profit, 7-event timeline, seller + bank info (account number masked), status logs, and linked payment record (with signed document URL). Mirrors the detail screen.

Timeline events returned (nulls for events that haven't occurred yet):

| Field | Value |
|---|---|
| `orderPlaced` | When the buyer placed the order |
| `orderDelivered` | When the order was marked delivered (= payout created) |
| `payoutPending` | Same timestamp as `orderDelivered` — payout enters PENDING immediately on delivery |
| `payoutScheduled` | When the hold period elapsed and payout moved to SCHEDULED |
| `onHold` | When the payout was put on hold (`null` if never held) |
| `processing` | When a control panel operator moved it to PROCESSING |
| `paidToSeller` | When payment was recorded and payout moved to PAID |

### 6.4 Process (bulk) — SCHEDULED → PROCESSING
**POST** `/control-panel/payouts/process`
```json
{ "payoutIds": ["id1", "id2"] }
```
Only `SCHEDULED` payouts are affected; bank details are snapshotted at this point. Returns `{ processed, skipped, message }`.

### 6.5 Process held (bulk) — ON_HOLD → PROCESSING
**POST** `/control-panel/payouts/process-held`
```json
{ "payoutIds": ["id1", "id2"], "reason": "Verified — proceeding directly to payment" }
```

Moves `ON_HOLD` payouts directly to `PROCESSING`, bypassing the re-queue → schedule flow. Use when the hold has been resolved and the payout should be paid immediately without waiting for another Thursday cycle.

| Field | Required | Notes |
|---|---|---|
| `payoutIds` | Yes | Non-empty array of payout IDs in `ON_HOLD` status |
| `reason` | No | Defaults to `"Processed directly from ON_HOLD"` if omitted. Strongly recommended for audit clarity. |

**Behaviour:**
- Only `ON_HOLD` payouts in the array are processed — any other status is silently skipped and counted in `skipped`.
- Bank details are re-snapshotted from the seller's current bank record at this moment (same as standard process flow).
- `onHoldReason` is cleared on the payout record.
- A `PayoutStatusLog` entry is written: `ON_HOLD → PROCESSING` with the provided reason and the operator's user ID.

**200:**
```json
{
  "processed": 2,
  "skipped": 0,
  "message": "2 payout(s) moved to PROCESSING from ON_HOLD"
}
```

**400** if no `ON_HOLD` payouts are found in the provided IDs.

### 6.6 Reschedule (bulk) — PROCESSING → SCHEDULED
**POST** `/control-panel/payouts/reschedule`
```json
{ "payoutIds": ["id1", "id2"], "reason": "Moved to processing by mistake — needs review" }
```

Rolls `PROCESSING` payouts back to `SCHEDULED`. Use when a payout was moved to PROCESSING in error, or needs to go back for re-review before payment is recorded.

| Field | Required | Notes |
|---|---|---|
| `payoutIds` | Yes | Non-empty array of payout IDs in `PROCESSING` status |
| `reason` | Yes | Mandatory — going backwards is a non-standard action and must always be audited |

**Behaviour:**
- Only `PROCESSING` payouts in the array are affected — any other status is silently skipped and counted in `skipped`.
- `processingAt` is cleared to `null` (the processing timestamp is no longer valid).
- `processedByUserId` is cleared to `null` (ownership of the processing action is revoked).
- `scheduledAt` is updated to `now` (fresh schedule timestamp).
- A `PayoutStatusLog` entry is written: `PROCESSING → SCHEDULED` with the provided reason and the operator's user ID.

**200:**
```json
{
  "updated": 2,
  "skipped": 0,
  "message": "2 payout(s) moved back to SCHEDULED from PROCESSING"
}
```

**400** if no `PROCESSING` payouts are found in the provided IDs, or if `reason` is missing.

### 6.7 Put on hold (bulk)
**POST** `/control-panel/payouts/hold`
```json
{ "payoutIds": ["id1"], "reason": "Bank account verification pending" }
```
Affects `SCHEDULED` or `PROCESSING` payouts.

### 6.8 Re-queue (bulk) — ON_HOLD → SCHEDULED
**POST** `/control-panel/payouts/requeue`
```json
{ "payoutIds": ["id1"], "reason": "Investigation cleared" }
```
Skips the 5-day wait (seller already waited). Sets `scheduledAt = now`.

### 6.9 Manual status override
**PATCH** `/control-panel/payouts/:payoutId/status`
```json
{ "status": "SCHEDULED", "reason": "Manual correction" }
```

### 6.10 Record payment — PROCESSING → PAID
**POST** `/control-panel/payouts/payments`
**Content-Type:** `multipart/form-data`

One unified endpoint for **all 4 types**. "Mark As Paid" (bulk) and "Pay seller individually" (single) both use it — the type is derived from the selection.

| Field | Notes |
|---|---|
| `payoutIds` | JSON array string, e.g. `["id1","id2"]` (a single-element array = ORDER payout) |
| `document` | file — bank slip / transfer receipt (PDF/PNG/JPG/WEBP, max 10MB) **required** |

Validates all selected payouts are `PROCESSING`, derives the type, creates a `PAY-EC-LK-…` record, and moves them all to `PAID`.

**200:**
```json
{
  "reference": "PAY-EC-LK-260626-0001",
  "type": "BATCH",
  "totalAmount": 250000.00,
  "sellerCount": 100,
  "payoutCount": 100,
  "recordedAt": "2026-06-26T10:00:00.000Z",
  "skipped": 0,
  "payouts": [
    { "storeName": "Singhagiri Private Limited Liability Company", "trackingNo": "FDE-10000001", "amount": 255999.00 }
  ]
}
```

### 6.11 Payout History — list recorded payments
**GET** `/control-panel/payouts/history`

| Query | Notes |
|---|---|
| `type` | `ORDER` \| `SELLER` \| `BATCH` \| `BULK` |
| `page`, `limit` | pagination |

Matches the Payout History tab columns: Payout ID · Date · Type · Sellers · Recorded By · Total Paid.
```json
{
  "data": [
    {
      "id": "...",
      "payoutId": "PAY-EC-LK-260626-9999",
      "date": "2026-08-12T16:30:00.000Z",
      "type": "ORDER",
      "sellerCount": 99,
      "payoutCount": 120,
      "recordedBy": "Mohamed Fouzan",
      "totalPaid": 999999.00
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 180, "pages": 9 }
}
```

### 6.12 Payout History detail
**GET** `/control-panel/payouts/history/:recordId`

Returns the record + reference document (signed URL) + every payout/seller paid in it.

---

## 7. Seller-Facing Endpoints

Require `Authorization: Bearer <seller-token>`. Seller only ever sees their own payouts, across all 5 statuses.

### 7.1 List payouts
**GET** `/partners/ecommerce/payments/payouts`

The seller sees the **same 5 statuses** as the control panel (`PENDING`, `SCHEDULED`, `PROCESSING`, `PAID`, `ON_HOLD`) — no collapsing.

| Query | Notes |
|---|---|
| `status` | `PENDING` / `SCHEDULED` / `PROCESSING` / `PAID` / `ON_HOLD` |
| `search` | order ID |
| `sort` | `NEWEST` (default) / `OLDEST` / `HIGHEST_VALUE` / `LOWEST_VALUE` |
| `page`, `limit` | pagination (limit max 50) |

```json
{
  "summary": {
    "pending":    { "count": 3,  "amount": 18500.00 },
    "scheduled":  { "count": 7,  "amount": 42000.00 },
    "processing": { "count": 2,  "amount": 12000.00 },
    "paid":       { "count": 35, "amount": 230000.00 },
    "onHold":     { "count": 2,  "amount": 18500.00 }
  },
  "data": [
    {
      "id": "...",
      "orderId": "24123110000001",
      "deliveredAt": "2026-08-18T11:00:00.000Z",
      "itemCount": 12,
      "status": "SCHEDULED",
      "totalEarnings": 25550.00,
      "scheduledAt": "...", "paidAt": null, "onHoldAt": null
    }
  ],
  "pagination": { "page": 1, "limit": 20, "total": 48, "pages": 3 }
}
```

### 7.2 Payout detail
**GET** `/partners/ecommerce/payments/payouts/:payoutId`

Returns the full breakdown (Order amount → Seller Discount → Commission → Payment Handling → Return & Refund → Penalties → Adjustments → Total Earnings), the 7-event timeline, payment reference, and masked bank details (only once paid). Timeline fields: `orderPlaced`, `orderDelivered`, `payoutPending`, `payoutScheduled`, `onHold`, `processing`, `paidToSeller` — null until each event occurs.

### 7.3 Payment Summary screen
**GET** `/partners/ecommerce/payments/summary`

| Query | Notes |
|---|---|
| `period` | `last7days` / `thisMonth` (default) / `last30days` / `last90days` / `lastYear` / `lifetime` / `custom` |
| `from` | `YYYY-MM-DD` — required when `period=custom` |
| `to` | `YYYY-MM-DD` — required when `period=custom` |

**Empty state** (seller has no payouts ever):
```json
{ "hasData": false }
```

**Normal response:**
```json
{
  "hasData": true,
  "balance": {
    "total": { "amount": 425120.00, "orderCount": 45 },
    "breakdown": {
      "pending":    { "amount": 59550.00, "orderCount": 13 },
      "scheduled":  { "amount": 123000.00, "orderCount": 10 },
      "processing": { "amount": 183020.00, "orderCount": 9 },
      "onHold":     { "amount": 59550.00, "orderCount": 13 }
    }
  },
  "nextPayoutDate": "2026-08-14",
  "performance": {
    "period": "thisMonth",
    "dateRange": { "from": "2026-08-01", "to": "2026-08-06" },
    "totalSales": 2955000.50,
    "totalDeductions": 55000.50,
    "totalRefunds": 5000.50,
    "netRevenue": 955000.50
  }
}
```

**Notes:**
- `balance.total.amount` = sum of `netAmount` across all non-PAID payouts (`PENDING + SCHEDULED + PROCESSING + ON_HOLD`). Can be negative.
- `balance.breakdown` shows all 4 non-PAID statuses individually — frontend must display all of them.
- `nextPayoutDate` — payouts process every **Thursday**. If today is Thursday the returned date is next Thursday (+7 days), never today.
- `performance.totalDeductions` = commissions + card fee + seller discounts combined.
- Trend/graph comparison data (vs previous period) is not yet in the response — to be added later.

---

## 8. Seeders

### Control Panel users
```bash
npx ts-node prisma/seeds/seed-control-panel-users.ts
```
Creates (idempotent):

| Email | Password |
|---|---|
| `owner@portal.lk` | `Owner@Portal26` |
| `finance@portal.lk` | `Finance@Portal26` |

> Change these passwords in production.

---

## 9. Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `PAYOUT_HOLD_DAYS` | `5` | Days in PENDING before auto-SCHEDULED |
| `CONTROL_PANEL_JWT_SECRET` | — | **Required.** Separate JWT secret for control panel |
| `CONTROL_PANEL_JWT_EXPIRES_IN` | `8h` | Control panel session length |
| `CARD_PAYMENT_FEE_RATE` | — | Card fee % used in payout commission/fee calc |

See [ENVIRONMENT_VARIABLES_GUIDE.md](ENVIRONMENT_VARIABLES_GUIDE.md).

---

## 10. Trigger Flow (System)

The payout is created when an order is marked `DELIVERED`. There are two trigger points, both of which call the **same** `PayoutInitiationService.initiatePayout(orderId)`:

- **Production:** the Koombiyo delivery webhook (`POST /webhook/koombiyo`, status_id `6` or `15`). After the webhook transaction commits (COD collection + status + tracking event), `initiatePayout` is fired (non-blocking) — see `KoombiyoWebhookService`.
- **Testing:** the courier simulation endpoint in `INTERNAL_API_DOCUMENTATION.md` (`SHIPPED → DELIVERED`).

On delivery:

1. `PayoutInitiationService.initiatePayout(orderId)` runs (non-blocking).
2. It computes the full breakdown (commissions, card fee, **delivery weight adjustment**), snapshots bank details, creates `Payout` (PENDING) + `PayoutBreakdown` + a `PayoutStatusLog`.
3. It schedules a BullMQ delayed job (`payout-scheduling` queue, delay = `PAYOUT_HOLD_DAYS`).
4. When the job fires, the breakdown is recalculated (picking up the final Koombiyo scanned weight / delivery charge) and the payout advances to `SCHEDULED`.

> Idempotency: an order that already has a payout is skipped — a duplicate delivered webhook is a safe no-op. The scheduling job only advances payouts still in `PENDING`.

---

## 11. Not Yet Implemented (breakdown sections currently empty)

These sections exist in the schema/response shape but return empty arrays / zero totals until their source systems are built:

- **Discounts** — needs a promotion/coupon application model
- **Returns & Refunds** — needs a returns/RMA model linked to order items
- **Penalties** — needs an order penalties model

> **Adjustments** are now **live** for the delivery weight-discrepancy case (see §3).
> Additional adjustment sources (manual control-panel corrections, etc.) can be added
> to the same `adjustments` array without an API shape change.

When built, they plug directly into `PayoutCalculatorService` and flow through to both the control panel and seller breakdown views without API shape changes.

