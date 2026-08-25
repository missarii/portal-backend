> **Document scope.** End-to-end architecture for handling offer/sale prices with start/end validity windows on Portal, covering every edge case at the offer boundary (the “11:59 PM problem”) across all three personas: **buyer**, **seller**, and **admin**.
> 
> 
> This document is the canonical reference for how Portal handles time-bounded pricing. It complements and extends the Cart Page Production Architecture Guide (§11 Pricing Pipeline) and the Checkout Page Production Architecture Guide (§8 Place Order Saga, §22 Pre-flight).
> 
> **Target stack.** Next.js / React / TypeScript / Tailwind (web), Flutter (mobile), NestJS (backend), PostgreSQL + Prisma + PgBouncer, **Valkey** (cache + scheduled invalidation), BullMQ (delayed jobs), Socket.io (real-time fan-out to all personas), WebXpay (payments).
> 

---

## Table of Contents

1. [The Problem in One Paragraph](about:blank#1-the-problem-in-one-paragraph)
2. [The Core Principle](about:blank#2-the-core-principle)
3. [Why This Exact Binding Moment](about:blank#3-why-this-exact-binding-moment)
4. [The Authoritative Clock](about:blank#4-the-authoritative-clock)
5. [Schema Additions](about:blank#5-schema-additions)
6. [The `effective_price()` Function — Single Source of Truth](about:blank#6-the-effective_price-function--single-source-of-truth)
7. [Cache Invalidation Strategy](about:blank#7-cache-invalidation-strategy)
8. [The Four Boundary Scenarios](about:blank#8-the-four-boundary-scenarios)
9. [Real-Time Fan-Out Architecture](about:blank#9-real-time-fan-out-architecture)
10. [Buyer Experience — Complete Specification](about:blank#10-buyer-experience--complete-specification)
11. [Seller Experience — Complete Specification](about:blank#11-seller-experience--complete-specification)
12. [Admin Experience — Complete Specification](about:blank#12-admin-experience--complete-specification)
13. [Notification Matrix Across Personas](about:blank#13-notification-matrix-across-personas)
14. [Audit & Forensics — Dispute-Ready Records](about:blank#14-audit--forensics--dispute-ready-records)
15. [Timezone Handling](about:blank#15-timezone-handling)
16. [Limited-Quantity Offers & Inventory Caps](about:blank#16-limited-quantity-offers--inventory-caps)
17. [Refunds, Returns & Cancellations Across the Boundary](about:blank#17-refunds-returns--cancellations-across-the-boundary)
18. [Fraud Patterns & Defences](about:blank#18-fraud-patterns--defences)
19. [Reporting & Analytics](about:blank#19-reporting--analytics)
20. [How Industry Giants Solve This](about:blank#20-how-industry-giants-solve-this)
21. [Edge Cases](about:blank#21-edge-cases)
22. [Implementation Checklist](about:blank#22-implementation-checklist)
23. [Anti-Patterns to Avoid](about:blank#23-anti-patterns-to-avoid)
24. [API Contract Summary](about:blank#24-api-contract-summary)
25. [Three Rules to Remember](about:blank#25-three-rules-to-remember)

---

## 1. The Problem in One Paragraph

A seller lists a product at a discounted offer price valid between two dates — say, ending at midnight, 30 April. A buyer adds the item to their cart at 11:30 PM, taps **Place Order** at 11:59:30 PM, gets redirected to WebXpay’s 3DS challenge, completes authentication at 12:02 AM, and the webhook arrives at 12:03 AM. Did they get the offer price? What does the seller see in their dashboard? What does an admin see if the buyer disputes the price three days later? What if the seller edits the offer’s end time at 11:55 PM? What if the offer also has a stock cap of 100 units and the 99th and 100th orders arrive within milliseconds of each other? This document answers all of those questions consistently, in a way that is correct, dispute-defensible, and identical across the buyer’s view, the seller’s view, and the admin’s view.

---

## 2. The Core Principle

> **The offer price is bound at the exact moment the `Order` row is inserted in `PENDING` state on the server — not at add-to-cart, not at checkout view render, not at payment authorisation, not at webhook receipt.**
> 

This is the *contract formation moment*. Every subsequent step (gateway redirect, 3DS challenge, webhook, inventory commit) honours that price. Conversely, even one millisecond late on the server clock means the standard price applies.

Three corollaries follow directly from this principle and are non-negotiable across the whole platform:

1. **The PostgreSQL `NOW()` is the only authoritative clock.** Application server clocks are advisory; client clocks are decorative.
2. **The cache must never outlive the offer.** Smart TTL plus scheduled invalidation at `offerEndsAt` keeps every view (buyer cart, seller dashboard, admin monitor) correct down to the second.
3. **The bound price is snapshotted on the order line, with full forensic context** (offer end time, standard price at the moment, whether offer was applied) so that every dispute is resolvable from the database alone.

---

## 3. Why This Exact Binding Moment

| Candidate moment | Why it’s wrong |
| --- | --- |
| **Add to cart** | Opens unlimited gaming — users park items at offer price forever. Locks platform-funded discounts to non-buyers. **No major marketplace does this.** |
| **Cart view / checkout view render** | Each render would create a contract; refreshing would re-bind. Inconsistent and gameable. |
| **Place Order tap (client clock)** | Client clock is untrustworthy. A user can move their device clock back and “tap before midnight.” |
| **Place Order receipt (server-side, PENDING insert)** ✅ | Server clock is authoritative. The user’s commitment moment is the moment the server accepts it. **This is the correct moment.** |
| **Payment authorisation (gateway success)** | A 3DS challenge can take 5+ minutes. A user who genuinely tapped at 11:59:30 with offer valid would unfairly lose the offer because their bank’s 3DS server was slow. |
| **Order CONFIRMED (post-webhook)** | Same problem as above, magnified by webhook delivery latency. |

The binding moment is therefore **the start of the Postgres transaction that creates the `Order` row** in Step 6 of the Checkout saga.

---

## 4. The Authoritative Clock

There is exactly **one** clock that decides whether an offer is active for pricing purposes. Every other clock is either a display convenience or an attack vector.

| Clock | Role | Trust Level |
| --- | --- | --- |
| Buyer’s device clock (browser, phone) | Display only | **Never** |
| Frontend countdown timer | Display only — driven by `serverTime` delivered with each API response | Display only |
| Application server (NestJS) clock | Logging, metrics, BullMQ job triggers | Advisory |
| **PostgreSQL `NOW()`** | **All pricing decisions, contract binding** | **Authoritative** |
| Payment gateway timestamps | Signature freshness only | Trusted within their concern |

### 4.1 NTP Discipline

Server 1 runs `chrony` with a tight max poll interval. Drift exceeding 100 ms triggers a Prometheus alert. Postgres derives `NOW()` from the server clock, but evaluates it once per statement (the `STABLE` qualifier on `effective_price()`), giving us atomic per-statement consistency.

### 4.2 Why Postgres Is The Truth, Not Node

If two NestJS instances on the same VPS drift by 200 ms (NTP poll lag), an offer ending at midnight would expire at 23:59:59.900 according to one instance and 00:00:00.100 according to the other. Different buyers would see different pricing depending on which instance their request hit. Routing all `NOW()` evaluations through Postgres eliminates this entirely — there is one Postgres process, one clock, one truth.

### 4.3 The Frontend Countdown — Computed, Not Trusted

Every API response that surfaces an offer includes:

```json
{
  "serverTime": "2026-04-29T18:30:00.123+05:30",
  "offer": {
    "endsAt": "2026-04-30T00:00:00+05:30",
    "secondsRemaining": 19799
  }
}
```

The frontend uses `secondsRemaining` to start its local timer and `serverTime` to detect drift. The countdown is purely a UX affordance — the buyer never gets pricing decisions from it.

---

## 5. Schema Additions

### 5.1 Variant — Offer Pricing Fields

```
model Variant {
  // ... existing fields (id, sku, currentPrice, compareAtPrice, stock, etc.) ...

  // Offer pricing
  offerPrice         Decimal?    @db.Decimal(12, 2)
  offerStartsAt      DateTime?
  offerEndsAt        DateTime?

  // Optional offer cap (limited-quantity offer)
  offerStockCap      Int?                                   // null = unlimited
  offerStockClaimed  Int          @default(0)              // counter

  // Offer metadata
  offerLabel         String?                                // 'Flash Sale', 'Black Friday', 'Summer Deal'
  offerCreatedBy     String?                                // sellerId
  offerCreatedAt     DateTime?
  offerLastEditedAt  DateTime?

  @@index([offerEndsAt])                                    // for cleanup scheduler
  @@index([sellerId, offerEndsAt])                          // for seller dashboard
}
```

### 5.2 OfferAuditLog — Append-Only Forensics

```
model OfferAuditLog {
  id            String   @id @default(cuid())
  variantId     String
  variant       Variant  @relation(fields: [variantId], references: [id])

  action        OfferAction                                 // CREATED, EDITED, DELETED, EXPIRED, AUTO_INVALIDATED, ADMIN_OVERRIDE
  actor         String                                       // 'seller:xxx', 'admin:xxx', 'system'

  // Snapshot of offer state before and after the action
  beforeState   Json?
  afterState    Json?

  // Context
  reason        String?                                      // free-text from admin tools
  ipAddress     String?
  userAgent     String?

  createdAt     DateTime @default(now())

  @@index([variantId, createdAt(sort: Desc)])
  @@index([actor, createdAt(sort: Desc)])
}

enum OfferAction {
  CREATED
  EDITED
  DELETED
  EXPIRED                 // natural expiry at offerEndsAt
  AUTO_INVALIDATED        // stock cap reached
  ADMIN_OVERRIDE          // admin extended/cancelled/honored
}
```

### 5.3 OrderItem — Price Snapshot Fields

```
model OrderItem {
  // ... existing fields ...

  // Pricing snapshot at the binding moment (immutable post-CONFIRMED)
  unitPrice              Decimal     @db.Decimal(12, 2)     // what the buyer is charged
  unitCompareAtPrice     Decimal?    @db.Decimal(12, 2)     // strikethrough display
  unitStandardPrice      Decimal     @db.Decimal(12, 2)     // currentPrice at order time

  // Offer-specific snapshot
  offerPriceApplied      Boolean     @default(false)
  offerEndsAtSnapshot    DateTime?                           // for forensic disputes
  offerLabelSnapshot     String?                             // 'Flash Sale' etc.
  bindingTime            DateTime    @default(now())         // server NOW() at insert
}
```

### 5.4 Indexes

| Index | Purpose |
| --- | --- |
| `Variant(offerEndsAt)` | The cache-invalidation scheduler queries for offers ending in the next 60s |
| `Variant(sellerId, offerEndsAt)` | Seller dashboard: “your active offers” |
| `OfferAuditLog(variantId, createdAt DESC)` | Admin offer-history view |
| `OrderItem(offerPriceApplied, bindingTime)` | Reporting: revenue at offer price per period |

---

## 6. The `effective_price()` Function — Single Source of Truth

Every pricing decision in the platform flows through this one Postgres function. There is no other code path that decides whether an offer is active.

```sql
CREATE OR REPLACE FUNCTION effective_price(v "Variant")
RETURNS NUMERIC AS $$
  SELECT
    CASE
      WHEN v."offerPrice"      IS NOT NULL
       AND v."offerStartsAt"   <= NOW()
       AND v."offerEndsAt"     >  NOW()
       AND (v."offerStockCap"  IS NULL OR v."offerStockClaimed" < v."offerStockCap")
       AND v."deletedAt"       IS NULL
      THEN v."offerPrice"
      ELSE v."currentPrice"
    END
$$ LANGUAGE SQL STABLE;
```

The `STABLE` qualifier lets Postgres evaluate `NOW()` once per statement — safe for our use, and critical for atomicity when reading many variants in one query.

### 6.1 Calling It from NestJS

```tsx
// Use Prisma raw query for price-sensitive reads
const rows = await prisma.$queryRaw<Array<{
  id: string;
  effectivePrice: Decimal;
  offerActive: boolean;
}>>`
  SELECT
    v.id,
    effective_price(v.*)                  AS "effectivePrice",
    (effective_price(v.*) <> v."currentPrice") AS "offerActive"
  FROM "Variant" v
  WHERE v.id = ANY(${variantIds}::text[])
`;
```

### 6.2 Where This Function Is Called

| Call site | Purpose |
| --- | --- |
| `CartCalculationService.calculate()` | Cart view pricing |
| `CheckoutService.recalculate()` | Checkout view pricing |
| **`PlaceOrderService.preflight()`** | **The binding moment — authoritative** |
| `OrderConfirmationService.commit()` | Sanity check during inventory commit |
| `SellerDashboardService.activeOffers()` | Seller’s view of which offers are currently live |
| `AdminOfferMonitor.activeOffers()` | Admin live monitoring |

The pre-flight call is the binding-moment call. The `Order`/`OrderItem` rows insert with `unitPrice = effective_price(v)` evaluated atomically inside the same Postgres transaction. **There is no window between price evaluation and order insert.**

---

## 7. Cache Invalidation Strategy

The cart guide caches `pricing:variant:{variantId}` for 60 seconds. Without intervention, an offer ending at 00:00:00 with cache populated at 23:59:30 would return the offer price until 00:00:30 — 30 seconds of incorrect pricing across every buyer’s cart and checkout view.

Three layered defences:

### 7.1 Layer 1 — Smart TTL (clamp to offer boundary)

```tsx
async cacheVariantPrice(variant: Variant) {
  let ttlSeconds = 60;

  if (variant.offerEndsAt) {
    const secondsUntilOfferEnds = Math.floor(
      (variant.offerEndsAt.getTime() - Date.now()) / 1000,
    );
    if (secondsUntilOfferEnds > 0 && secondsUntilOfferEnds < 60) {
      ttlSeconds = secondsUntilOfferEnds;        // never cache past offer end
    }
  }

  if (variant.offerStartsAt && variant.offerStartsAt > new Date()) {
    const secondsUntilOfferStarts = Math.floor(
      (variant.offerStartsAt.getTime() - Date.now()) / 1000,
    );
    if (secondsUntilOfferStarts > 0 && secondsUntilOfferStarts < ttlSeconds) {
      ttlSeconds = secondsUntilOfferStarts;
    }
  }

  await this.valkey.set(
    `pricing:variant:${variant.id}`,
    JSON.stringify(snapshot),
    ttlSeconds,
  );
}
```

### 7.2 Layer 2 — Scheduled Invalidation (exact-second accuracy)

When an offer is created or edited, schedule a BullMQ delayed job to fire at `offerEndsAt`:

```tsx
async scheduleOfferExpiry(v: Variant) {
  const delayStart = v.offerStartsAt!.getTime() - Date.now();
  const delayEnd = v.offerEndsAt!.getTime() - Date.now();

  if (delayStart > 0) {
    await this.bull.add(
      'offer-start',
      { variantId: v.id },
      { delay: delayStart, jobId: `offer-start:${v.id}` },
    );
  }

  if (delayEnd > 0) {
    await this.bull.add(
      'offer-end',
      { variantId: v.id },
      { delay: delayEnd, jobId: `offer-end:${v.id}` },
    );
  }
}
```

The `jobId` makes it idempotent: editing the offer’s end time replaces the previous job, never duplicates it.

The `offer-end` worker:
1. Invalidates `pricing:variant:{variantId}`.
2. Walks the `variant:in_carts:{variantId}` reverse index (from the cart guide) to find affected users.
3. Invalidates each user’s `cart:view:{userId}` and `checkout:view:{userId}`.
4. Emits `offer:ended` via Socket.io to the buyer’s room, the seller’s room, and the admin room (§9).
5. Writes an `OfferAuditLog` row with `action = EXPIRED, actor = 'system'`.

### 7.3 Layer 3 — Pre-flight Always Re-validates from Database

Even with the smart cache and the scheduled invalidator, **the place-order pre-flight does not trust the cache**. It runs `effective_price()` directly against the database, and the result feeds the binding moment. The cache is for the *view*; the contract talks to the database. This is defence-in-depth.

---

## 8. The Four Boundary Scenarios

Assume offer ends at `2026-04-30 00:00:00 +05:30`. Server clock is NTP-synced and authoritative.

### Scenario A — Tap before midnight, payment completes after midnight

| Time (SLT) | Event |
| --- | --- |
| `23:59:30.250` | Buyer taps Place Order |
| `23:59:30.310` | Server pre-flight evaluates `effective_price()` → offer price |
| `23:59:30.350` | Postgres TX begins, `Order`/`OrderItem` inserted in PENDING. **Contract bound at offer price.** |
| `23:59:30.420` | WebXpay session initiated |
| `00:02:14.000` | Buyer completes 3DS |
| `00:02:15.300` | Webhook received; signature OK |
| `00:02:16.500` | Inventory committed; `Order = CONFIRMED`. Price already bound; webhook cannot change it. |

**Result:** Offer price honoured. ✅

**What each persona sees:**
- **Buyer:** order confirmation at offer price, “You saved Rs. X” banner on the order details page.
- **Seller:** new SubOrder appears in dashboard with the offer price, attributed to the offer campaign.
- **Admin:** order created at offer price, audit log shows `bindingTime = 23:59:30.350` (within window).

### Scenario B — Tap after midnight

| Time (SLT) | Event |
| --- | --- |
| `00:00:01.000` | Buyer taps Place Order |
| `00:00:01.080` | Pre-flight: `NOW() >= offerEndsAt` → offer expired → `effective_price()` returns `currentPrice` |
| `00:00:01.090` | Recompute total at standard price; drift exceeds Rs. 1 tolerance vs `calcIntentId` |
| `00:00:01.100` | Reject with `409 PRICE_CHANGED` plus `refreshedView` |
| `00:00:01.300` | Frontend modal: *“The offer on Item X ended at 12:00 AM. The standard price is now Rs. Y. Continue at the new price?”* |

**Result:** Standard price; explicit acknowledgement required. ✅

### Scenario C — Tap before midnight, payment fails, retry after midnight

The genuinely interesting case.

| Time (SLT) | Event |
| --- | --- |
| `23:58:00` | Buyer taps Place Order |
| `23:58:00.300` | `Order` PENDING inserted at offer price |
| `23:59:30` | 3DS declined (insufficient funds) |
| `23:59:31` | Webhook → `Order = PAYMENT_FAILED` |
| `00:01:00` | Buyer taps `Retry Payment` with a different card |

Two industry options:

| Policy | Behaviour | Used by |
| --- | --- | --- |
| **Strict (re-price on retry)** | Treat retry as a fresh binding moment | Some bank-led platforms |
| **Lenient (preserve offer for the order)** ✅ | Same order, same contract; offer price preserved as long as `Order.expiresAt > NOW()` | **Amazon, Daraz, Noon, Shopee — recommended for Portal** |

The user’s commitment was at 23:58:00; their bank failing them is not their fault. The order’s `expiresAt` (15 minutes from creation, per the Checkout guide) bounds the grace.

```tsx
// /v1/orders/:id/retry-payment
if (order.expiresAt < new Date()) {
  throw new ConflictException('ORDER_EXPIRED');
}
// Otherwise: new Payment row, same Order, same offer-price snapshot. ✅
```

### Scenario D — Tap before midnight, request arrives after midnight (network latency)

| Time (SLT) | Event |
| --- | --- |
| `23:59:59.800` | Buyer taps (client clock) |
| `00:00:00.450` | Request arrives at server (650 ms latency) |
| `00:00:00.460` | Pre-flight: offer expired → `409 PRICE_CHANGED` |

**Result:** Standard price. The server clock is the only authoritative clock; allowing client-clock to override would be a fraud vector. ✅

**UX softener (mandatory):** disable the Place Order button at `offerEndsAt − 2 seconds` with the tooltip *“Offer ending — please refresh to see updated prices.”* This deflects most network-latency complaints.

---

## 9. Real-Time Fan-Out Architecture

When an offer ends, **three rooms** must learn about it within seconds. Portal’s existing Socket.io infrastructure (per Real-Time Implementation Guide) handles this through three distinct rooms.

```
┌──────────────────────────────────────────────────────────────────┐
│                       offer-end BullMQ job                        │
│                                                                   │
│  1. Invalidate pricing:variant:{variantId}                        │
│  2. Walk variant:in_carts:{variantId} reverse index               │
│  3. Invalidate each affected cart/checkout view                   │
│  4. Write OfferAuditLog (EXPIRED, system)                         │
│  5. Emit Socket.io events (below)                                 │
│  6. Outbox 'offer.ended' → BullMQ post-fanout (Kafka post-launch) │
└────────────────────────────┬─────────────────────────────────────┘
                             │
                ┌────────────┼─────────────────────────┐
                ▼            ▼                         ▼
   ┌─────────────────┐  ┌─────────────────┐  ┌──────────────────────┐
   │ user:{buyerId}  │  │ seller:{sellerId}│  │  admin:offers        │
   │ (one per buyer  │  │ (the offer's     │  │  (broadcast to all   │
   │ with this in    │  │ owner)           │  │  online admin users) │
   │ cart)           │  │                  │  │                      │
   │                 │  │                  │  │                      │
   │ Event:          │  │ Event:           │  │ Event:               │
   │ cart:offer:     │  │ seller:offer:    │  │ admin:offer:         │
   │ ended           │  │ ended            │  │ ended                │
   │                 │  │                  │  │                      │
   │ Payload:        │  │ Payload:         │  │ Payload:             │
   │ - variantId     │  │ - variantId      │  │ - variantId          │
   │ - newPrice      │  │ - totalSold      │  │ - sellerId           │
   │ - cartItemId    │  │ - revenue        │  │ - totalSold          │
   │                 │  │ - savingsGiven   │  │ - revenue            │
   └─────────────────┘  └─────────────────┘  └──────────────────────┘
```

### 9.1 Room Definitions

Per the Real-Time Implementation Guide, each user joins on connection. Adding the admin offer-monitor room:

| Room | Members | Used For |
| --- | --- | --- |
| `user:{userId}` | Every authenticated buyer device | Cart, checkout, order events |
| `seller:{sellerId}` | Every connected seller-hub session for that seller | Order, inventory, **offer events** |
| `admin:offers` | Every connected admin user with offer-management permission | Live offer monitoring |
| `admin:operations` | Every connected admin user with operations permission | Risk, fraud, dispute alerts |

### 9.2 Fan-Out Performance

The `variant:in_carts:{variantId}` Valkey set means we touch only carts that actually contain the variant — not every cart on the platform. For a popular flash-sale item with 5,000 carts, the fan-out is 5,000 Socket.io emits, completed in well under a second on Server 1.

---

## 10. Buyer Experience — Complete Specification

### 10.1 Product Detail Page (PDP)

**Visible elements:**
- Strikethrough `compareAtPrice` and live offer price.
- `Save Rs. X (Y% off)` badge.
- **Live countdown timer** (“Offer ends in 02:14:35”) driven by `serverTime + offerEndsAt`.
- `offerLabel` (“Flash Sale”, “Summer Deal”) if set.

**On offer end while user is viewing the page:**
- Socket.io `offer:ended` arrives in `user:{userId}` room.
- React Query invalidates `['product', productId]` query.
- Page re-renders showing standard price with `Offer ended` ribbon.
- Toast: *“This offer just ended. Standard price now applies.”*

### 10.2 Cart Page

Each cart line shows:
- The bound offer price.
- The strikethrough standard price.
- **A small clock icon** with “Offer ends in HH:MM:SS” if offer ends within 24 hours.

When an offer ends while the user has the item in cart:
- Cart row’s `pricing:variant:*` is auto-invalidated (§7.2).
- Cart view recomputed → row now shows standard price.
- Socket.io `cart:item:price_changed` fires.
- Frontend shows a **non-blocking banner**: *“Offer on Item X ended — price updated to Rs. Y.”*
- The user must explicitly tap a `Continue with new price` confirmation to enable Place Order again — preventing accidental purchase at the new price.

### 10.3 Checkout Page

The checkout snapshot (`cart:checkout:{userId}`) is taken at the moment the user clicks “Check out” from the cart, with a 10-minute TTL (per Checkout guide §4). Within that 10-minute window:

- The snapshot prices are *displayed* — but the place-order pre-flight always re-validates against `effective_price()`.
- A **second-tier countdown banner** appears if any line’s offer ends in the next 5 minutes: *“Offer on Item X ends in 02:34. Complete checkout before then to lock the price.”*
- Buyer tapping Place Order in the last 2 seconds is blocked client-side.

### 10.4 The Place Order Moment

```
1. Pre-flight runs effective_price() inside the Postgres transaction.
2. If price equals what the user saw (within Rs. 1 tolerance) → bind it on the OrderItem.
3. If price differs → 409 PRICE_CHANGED with refreshedView.
4. Frontend renders an explicit modal:

   ┌─────────────────────────────────────────────────────┐
   │  Prices have changed                                │
   │                                                     │
   │  • AeroX Pro 4K Drone:                              │
   │    Was: Rs. 10,000  →  Now: Rs. 20,000             │
   │    Reason: Offer ended at 12:00 AM (2 minutes ago) │
   │                                                     │
   │  Your new total: Rs. 30,000 (was Rs. 20,000)       │
   │                                                     │
   │  [ Cancel ]   [ Continue at new price ]            │
   └─────────────────────────────────────────────────────┘
```

The buyer’s explicit acknowledgement creates a *new* `calcIntentId` and a fresh Place Order attempt — the original idempotency key is consumed and the new attempt uses a fresh one.

### 10.5 Order Details Page (Post-Purchase)

After a successful order at offer price, the order details page shows:

```
AeroX Pro 4K Drone × 2
Rs. 10,000 each
You saved Rs. 10,000 — Flash Sale price
Order placed: 29 Apr 2026, 11:59 PM
```

The `You saved` line is computed from `unitStandardPrice − unitPrice`. The “Flash Sale price” reflects `offerLabelSnapshot`. This text persists forever, unaffected by future changes to the variant’s offer state.

### 10.6 Buyer Notifications

| Event | Channel | Trigger |
| --- | --- | --- |
| Offer started on a wishlist item | FCM push + email | Per-buyer subscription, deduped per offer |
| Offer ending soon (in cart) | FCM push | `offerEndsAt − 30 min` if cart has variant + idle |
| Price dropped while in cart | Socket.io toast + FCM (if app closed) | Variant `currentPrice` decreased |
| Offer ended while in cart | Socket.io banner | `offer-end` job |
| Order placed at offer price | Order confirmation email | Standard place-order flow, with “You saved” line |
| Pre-flight rejected due to expired offer | In-page modal | 409 response |

Buyer notification preferences should let users opt out of “Offer started” and “Ending soon” pushes — these are marketing-grade and can be over-eager.

---

## 11. Seller Experience — Complete Specification

This is where my previous answer was thinnest. Below is the full picture.

### 11.1 Creating an Offer

The seller-hub form for offer creation captures:

| Field | Notes |
| --- | --- |
| Offer price | Must be < `currentPrice`; rejected otherwise |
| Starts at (date + time, seller’s local TZ) | Stored as UTC; default = “now” |
| Ends at (date + time, seller’s local TZ) | Stored as UTC; required |
| Offer stock cap | Optional; if set, limits the total redemptions across all buyers |
| Offer label | Optional; default = “Sale” |

**Confirmation step (mandatory):**

```
┌───────────────────────────────────────────────────────────────┐
│  Confirm offer                                                │
│                                                               │
│  AeroX Pro 4K Drone — variant "Desert Titanium 512 GB"       │
│                                                               │
│  Offer price:   Rs. 10,000   (was Rs. 20,000 — 50% off)      │
│  Starts:        29 Apr 2026, 12:00 AM Sri Lanka time          │
│  Ends:          30 Apr 2026, 12:00 AM Sri Lanka time          │
│  Stock cap:     Unlimited                                     │
│                                                               │
│  Buyers who place orders even one second after this end time  │
│  will pay the standard price. There is no grace period.       │
│                                                               │
│  [ Edit ]   [ Confirm and publish ]                           │
└───────────────────────────────────────────────────────────────┘
```

This single UX detail prevents the most common seller complaint (“my offer ended at the wrong time”) which is almost always a timezone misunderstanding.

On submit:
1. `Variant` row updated with offer fields.
2. `OfferAuditLog` row inserted (`CREATED`, actor = `seller:xxx`).
3. BullMQ `offer-start` and `offer-end` jobs scheduled (§7.2).
4. Affected carts (any variant in active carts) get a Socket.io `offer:started` push so they see the lower price immediately.
5. Search index updated to surface the new price (separate concern, handled by the search subsystem).

### 11.2 Editing or Deleting an Offer

Allowed transitions and their consequences:

| Action | Allowed when | Effect on already-bound orders | Effect on active carts |
| --- | --- | --- | --- |
| Increase `offerEndsAt` (extend) | Any time before original end | None (orders already bound at offer price stay bound) | All affected carts get Socket.io update; countdowns extend |
| Decrease `offerEndsAt` (shorten) | Any time before original end | None | Affected carts get update; banner: *“Offer end time changed”*; countdowns shorten |
| Decrease `offerPrice` (deeper discount) | Any time | Existing orders are *not* refunded the difference (they had already accepted) | Affected carts updated; Socket.io toast |
| Increase `offerPrice` (less discount) | **Blocked** by validation | — | — |
| Delete offer entirely | Any time | None | Affected carts updated; banner: *“Offer ended”* |
| Change `offerStartsAt` after offer has started | **Blocked** | — | — |
| Add a stock cap mid-offer | **Blocked** | — | — |

Each of these writes a row to `OfferAuditLog` with the before/after JSON and the seller’s IP, for full traceability.

> **Why “increase price” is blocked:** Allowing sellers to retroactively make offers worse is a bait-and-switch surface. If a seller wants to end an offer early, they must delete it (which writes a clear audit row) rather than silently change the offer to a smaller discount.
> 

### 11.3 Seller Dashboard — Live Offer Monitoring

The seller-hub homepage includes an **Offers panel** showing:

| Column | Source |
| --- | --- |
| Variant title | `Variant.title` |
| Offer price | `Variant.offerPrice` |
| Standard price | `Variant.currentPrice` |
| Discount % | computed |
| Status | `Scheduled` / `Live` / `Ended` / `Stock cap reached` (computed from times and counter) |
| Live countdown | Computed from `serverTime + offerEndsAt` (Socket.io updates) |
| Units sold so far | `offerStockClaimed` |
| Stock cap | `offerStockCap` (or “Unlimited”) |
| Revenue at offer price | Aggregated from `OrderItem WHERE offerPriceApplied = true AND productId = X AND bindingTime BETWEEN offerStartsAt AND offerEndsAt` |
| Buyer savings given | Sum of `(unitStandardPrice − unitPrice) × quantity` |

The panel is a **single Postgres query** (one materialised view if it gets heavy, but at launch a regular query is fine):

```sql
SELECT
  v.id,
  v.title,
  v."offerPrice",
  v."currentPrice",
  CASE
    WHEN v."offerStartsAt" > NOW() THEN 'SCHEDULED'
    WHEN v."offerEndsAt"  <= NOW() THEN 'ENDED'
    WHEN v."offerStockCap" IS NOT NULL AND v."offerStockClaimed" >= v."offerStockCap" THEN 'STOCK_CAP_REACHED'
    ELSE 'LIVE'
  END                                                AS status,
  v."offerStartsAt",
  v."offerEndsAt",
  v."offerStockClaimed",
  v."offerStockCap",
  COALESCE(stats.units_sold, 0)                      AS units_sold_at_offer,
  COALESCE(stats.revenue_at_offer, 0)                AS revenue_at_offer,
  COALESCE(stats.savings_given, 0)                   AS savings_given
FROM "Variant" v
LEFT JOIN LATERAL (
  SELECT
    SUM(oi.quantity)                                AS units_sold,
    SUM(oi.quantity * oi."unitPrice")               AS revenue_at_offer,
    SUM(oi.quantity * (oi."unitStandardPrice" - oi."unitPrice")) AS savings_given
  FROM "OrderItem" oi
  JOIN "SubOrder" so ON so.id = oi."subOrderId"
  JOIN "Order"    o  ON o.id  = so."orderId"
  WHERE oi."variantId" = v.id
    AND oi."offerPriceApplied" = TRUE
    AND oi."bindingTime" BETWEEN v."offerStartsAt" AND v."offerEndsAt"
    AND o.status NOT IN ('PENDING', 'PAYMENT_FAILED', 'EXPIRED', 'INVENTORY_FAILED', 'CANCELLED')
) stats ON TRUE
WHERE v."sellerId" = :sellerId
  AND v."offerEndsAt" IS NOT NULL
ORDER BY v."offerEndsAt" DESC;
```

Cached in Valkey at `seller:offers:dashboard:{sellerId}` with TTL 30 s, invalidated on any offer or order event for that seller.

### 11.4 Per-Order View From Seller Side

When the seller opens a SubOrder, each line shows:

```
AeroX Pro 4K Drone × 2

Buyer paid:           Rs. 10,000 each   (Flash Sale price)
Standard price:       Rs. 20,000 each   (strikethrough)
Buyer savings:        Rs. 10,000 each
Bound at:             29 Apr 2026, 11:59:30.350 PM SLT
Offer ended:          30 Apr 2026, 12:00:00 AM SLT (29 sec after binding)

Your payout per unit: Rs. 9,000        (Rs. 10,000 − 10% commission)
Total payout:         Rs. 18,000
```

This is critical for **seller trust**. A seller who sees `Rs. 10,000` on an order placed at 11:59:30 must understand exactly why that price applied and how their payout was computed. The `bindingTime` and `offerEndsAtSnapshot` make this transparent.

### 11.5 Seller Payouts — Frozen at Order Time

Per the Checkout guide §6.2 and §7.4:

```
SubOrder.subtotal           = Σ (OrderItem.unitPrice × quantity)
SubOrder.platformCommission = Σ (lineTotal × category.commissionRate)
SubOrder.sellerPayout       = subtotal − commission − platform-funded discounts allocated
```

The **`unitPrice` is the offer price that was bound at the order moment**, not the current live price. If the offer ends and the seller raises their `currentPrice` afterwards, the bound order’s payout is unaffected. This is the same correctness property as commission rates: orders are billed and paid at the conditions in effect at the binding moment, frozen forever.

### 11.6 Seller Notifications

| Event | Channel | When |
| --- | --- | --- |
| Offer started | Email + seller-hub toast | At `offerStartsAt` (scheduled job) |
| Offer ending in 1 hour | Email + seller-hub toast | `offerEndsAt − 1h` |
| Offer ended | Email summary + seller-hub toast | At `offerEndsAt` |
| Stock cap reached | FCM push + email | `offerStockClaimed = offerStockCap` |
| Each new order at offer price | Existing `order:new` event (Real-Time Guide), with offer label included |  |

The “offer ended” email includes a summary: units sold, revenue, savings given, conversion uplift vs the prior 7 days.

### 11.7 Offer Reporting (Seller-Hub Analytics Tab)

Sellers see, per offer campaign:

- Total units sold at offer price.
- Total revenue at offer price.
- Total buyer savings (their gross-margin contribution).
- Conversion rate of cart-add to order during the campaign vs the prior 7 days.
- Top buyers (anonymised) by units bought.

All sourced from `OrderItem WHERE offerPriceApplied = TRUE`.

---

## 12. Admin Experience — Complete Specification

The admin role exists for moderation, dispute resolution, fraud detection, and platform health. The offer system needs distinct surfaces for each.

### 12.1 Live Offer Monitor (Real-Time Dashboard)

Admin panel page at `/admin/offers/live` shows every currently active offer across the marketplace:

| Column | Notes |
| --- | --- |
| Variant title | with seller name |
| Seller | clickable to seller profile |
| Offer price / standard price / discount % |  |
| Status | Scheduled / Live / Ending soon (<1h) / Stock cap reached / Ended |
| Time remaining | live countdown |
| Units sold | with offer cap if applicable |
| Revenue | running total |
| Velocity | orders/min — for spotting suspicious surges |

Real-time updates via the `admin:offers` Socket.io room (§9). Admins can filter by seller, category, status, end time.

### 12.2 Offer Moderation (Pre-Approval, If Enabled)

Two operating modes — Portal can choose at launch:

| Mode | Description | Recommendation |
| --- | --- | --- |
| **Auto-approve** | All seller offers go live immediately; admin reviews after the fact | Recommended at launch (low friction for sellers) |
| **Approval required** | Offers enter `PENDING_APPROVAL` state; admin must approve before going live | Switch to this if seller-driven fraud emerges |

Schema supports both with a single `Variant.offerStatus` enum field; the place-order pre-flight checks status and returns `PENDING_APPROVAL` offers as inactive.

If approval mode is on:
- A new `OfferApproval` admin queue exists.
- Admins see proposed offers with auto-flagged risk indicators (price too low, suspicious seller, wrong category).
- Approve / reject / request changes flow.
- Audit log row written for every action.

### 12.3 Dispute Resolution View

This is the single most important admin surface. When a buyer claims *“I tapped before midnight and was charged the wrong price”*, the admin needs all the facts in one screen.

The Order Details (Admin View) page for an item shows:

```
┌────────────────────────────────────────────────────────────────────┐
│  Order PO-2026-04-29-000123 — Item AeroX Pro 4K Drone × 2          │
│                                                                    │
│  PRICING TIMELINE                                                  │
│  ─────────────────────────────────────────────────────────────────│
│  Offer "Flash Sale" was active from:                               │
│    29 Apr 2026, 12:00:00.000 AM SLT                                │
│  Offer scheduled to end at:                                        │
│    30 Apr 2026, 12:00:00.000 AM SLT                                │
│  Server clock at order time:                                       │
│    29 Apr 2026, 11:59:30.350 PM SLT                                │
│  Server NTP drift at that moment:                                  │
│    +12 ms (within tolerance)                                       │
│                                                                    │
│  Order PENDING insert (binding moment):                            │
│    29 Apr 2026, 11:59:30.354 PM SLT                                │
│  Pre-flight evaluation of effective_price():                       │
│    Returned: Rs. 10,000 (offer price)   ✓ Within window            │
│                                                                    │
│  Buyer's bound unit price:           Rs. 10,000                    │
│  Standard price at that moment:      Rs. 20,000                    │
│  Buyer savings:                      Rs. 10,000                    │
│  Offer label snapshot:               "Flash Sale"                  │
│                                                                    │
│  PAYMENT TIMELINE                                                  │
│  ─────────────────────────────────────────────────────────────────│
│  WebXpay session initiated:          11:59:30.420 PM SLT           │
│  3DS challenge completed:            12:02:14 AM SLT (Apr 30)      │
│  Webhook received:                   12:02:15 AM SLT               │
│  Inventory committed:                12:02:16 AM SLT               │
│  Order CONFIRMED:                    12:02:16 AM SLT               │
│                                                                    │
│  CONCLUSION: Offer price was correctly applied. Order was          │
│  bound 29.65 seconds before offer expiry. Subsequent payment       │
│  steps did not affect the bound price.                             │
│                                                                    │
│  [ View raw audit log ]   [ Override price ]   [ Issue refund ]    │
└────────────────────────────────────────────────────────────────────┘
```

Every value here is derived from the database — `OrderItem.bindingTime`, `OfferAuditLog`, `OrderEvent`, `Payment.gatewayResponse`. **No log files needed for dispute resolution.**

### 12.4 Admin Override Tools

Sometimes the right answer is to honour an offer past its end, or to refund a difference. Admins have explicit tools — every use writes an immutable audit row.

| Tool | Use Case | Effect |
| --- | --- | --- |
| **Extend offer** | Seller forgot to extend a popular sale; or offer ended due to a system glitch | Sets new `offerEndsAt`; reschedules `offer-end` BullMQ job; emits Socket.io updates |
| **Honour expired offer for an order** | Buyer tapped 100 ms after expiry due to network latency; goodwill gesture | Issues a partial refund equal to (`unitStandardPrice − offerPrice`) × qty; `OrderEvent` records the override |
| **Force-end offer** | Reported abuse (e.g., offer used for illegal listing) | Sets `offerEndsAt = NOW()`; immediate cache invalidation; Socket.io fan-out |
| **Seller offer fraud freeze** | Seller running fake “always Rs. X off, every day” loops to game search ranking | Disables the seller’s offer-creation capability platform-wide; admin review required |

Each tool is a separate endpoint with its own admin permission and writes a distinct `OrderEvent` or `OfferAuditLog` row.

### 12.5 Cross-Marketplace Reporting (Admin Analytics)

Admin dashboards aggregate:

| Metric | Source |
| --- | --- |
| Platform GMV at offer price (period) | `Σ OrderItem.unitPrice × quantity WHERE offerPriceApplied = TRUE` |
| Platform GMV at standard price (period) | `Σ OrderItem.unitPrice × quantity WHERE offerPriceApplied = FALSE` |
| Total buyer savings (period) | `Σ (unitStandardPrice − unitPrice) × quantity WHERE offerPriceApplied = TRUE` |
| Top sellers by offer volume | grouped by `sellerId` |
| Conversion uplift during offers | computed against pre-offer baseline |
| Active offer count, scheduled offer count, ended offer count | grouped by status |
| Disputes per 1,000 offer orders | from support ticketing system, joined |

These power Portal’s commercial decisions — which categories benefit most from offers, which sellers are using them well, which are abusing them.

### 12.6 Admin Notifications

| Event | Channel | When |
| --- | --- | --- |
| Suspicious offer pattern detected | Telegram + email (Operations Guide alerting) | Fraud rules trigger (§18) |
| Offer dispute filed by buyer | In-admin queue + email | Buyer files via support |
| High-velocity offer (>50 orders/min) | Real-time admin dashboard | Live offer monitor |
| Offer auto-invalidated for stock cap | Admin log feed | Stock cap reached |
| NTP drift > 100 ms | Telegram (system alert) | Prometheus rule |

---

## 13. Notification Matrix Across Personas

A consolidated view of every offer-lifecycle event and which persona learns about it:

| Event | Buyer | Seller | Admin |
| --- | --- | --- | --- |
| Offer scheduled | — | Email confirmation | Audit log entry |
| Offer goes live | Push if wishlisted | Email + dashboard toast | Live monitor entry |
| Offer ending in 1h | Push if in cart | Email + toast | — |
| Offer ending in 30min | Push if in cart + idle | — | — |
| Offer ended (natural) | Banner if in cart/checkout | Email summary + toast | Audit log + dashboard update |
| Offer ended (stock cap) | Banner if in cart | FCM push + email | Live monitor + audit |
| Offer extended by seller | Cart toast: *“Offer extended”* | Hub confirmation | Audit log |
| Offer shortened by seller | Cart banner: *“Offer end time changed”* | Hub confirmation | Audit log + risk flag if pattern |
| Offer deleted by seller | Cart banner: *“Offer ended”* | Hub confirmation | Audit log + risk flag if pattern |
| Offer admin-extended | Cart toast | Email | Audit log |
| Offer admin-force-ended | Cart banner | Email + reason | Audit log |
| Offer order placed (success) | Order confirmation | `order:new` (Real-Time Guide) | Live monitor counter |
| Place Order rejected at boundary | In-page modal | — | Counter increment for analytics |
| Buyer disputes offer pricing | Support ticket | Email if seller-side discussion needed | Dispute queue entry |

---

## 14. Audit & Forensics — Dispute-Ready Records

Every offer-affecting event leaves a permanent record. Three tables together provide full forensic coverage:

| Table | What It Records |
| --- | --- |
| `Variant` | Current state of any active offer |
| `OfferAuditLog` | Every change to that state, with before/after JSON, actor, IP, reason |
| `OrderItem` | Frozen snapshot of the offer state at the binding moment for this specific order |
| `OrderEvent` | Every state transition on the order, including admin overrides |

A dispute query — *“What price was offered to buyer X on item Y at the moment of their order, and was the offer still active at that exact moment?”* — is a single SQL JOIN. There is no scenario in which the answer requires log files, gateway logs, or seller statements.

### 14.1 Retention

| Table | Retention |
| --- | --- |
| `Variant` | Lifetime of the variant |
| `OfferAuditLog` | 7 years (compliance with consumer-protection / tax retention norms; confirm with Portal counsel) |
| `OrderItem` (offer fields) | Lifetime of the order (i.e., forever) |
| `OrderEvent` | Lifetime of the order |

---

## 15. Timezone Handling

Sellers in Sri Lanka think in `Asia/Colombo` (+05:30). The database stores everything in UTC. Wires carry ISO-8601 with offset. No exceptions.

| Surface | Format |
| --- | --- |
| Database column | `timestamptz` (Postgres handles natively) |
| API response | ISO-8601 with offset, e.g. `"offerEndsAt": "2026-04-30T00:00:00+05:30"` |
| Seller hub form | Date-time picker in seller’s local TZ, converted to UTC on submit |
| Buyer-facing countdown | Computed in browser from `offerEndsAt` (carries TZ), displayed in user’s local TZ |
| Admin dashboard | Default Sri Lankan time, with TZ toggle for cross-region admins |
| Email templates | Always include explicit TZ (“12:00 AM Sri Lanka time / SLT”) |
| Audit log display | Always Sri Lankan time with explicit `+05:30` suffix |

Sri Lanka does not observe daylight saving, simplifying the picture. For future markets that do (e.g., expansion to a market that observes DST), the UTC storage means the conversion handles it automatically — the *display* layer changes, the contract layer does not.

---

## 16. Limited-Quantity Offers & Inventory Caps

The `offerStockCap` field supports “first 100 buyers” style flash deals.

### 16.1 Atomic Counter Increment

The cap is enforced via the same Lua-script pattern as coupon caps (Cart guide §20.3) and stars redemption (Checkout guide §20.2):

```lua
-- offer-claim.lua
-- KEYS[1] = offer:claimed:{variantId}
-- ARGV[1] = quantity to claim
-- ARGV[2] = stock cap

local current = tonumber(redis.call('GET', KEYS[1]) or 0)
local req     = tonumber(ARGV[1])
local cap     = tonumber(ARGV[2])

if cap > 0 and (current + req) > cap then
  return 0   -- cap exhausted
else
  redis.call('INCRBY', KEYS[1], req)
  return 1   -- claimed
end
```

The script runs atomically in Valkey. The increment is mirrored to `Variant.offerStockClaimed` in the same Postgres transaction as the order insert; a nightly reconciliation job ensures Valkey and Postgres counters align.

### 16.2 The Two-Counter Strategy

- **Valkey counter (`offer:claimed:{variantId}`)** — fast atomic check, hit on every place-order pre-flight.
- **Postgres counter (`Variant.offerStockClaimed`)** — durable; reconciled nightly; survives Valkey eviction.

If Valkey is down, the pre-flight falls back to:

```sql
SELECT "offerStockClaimed" FROM "Variant" WHERE id = :id FOR UPDATE
```

…then validates, then increments. Slower but correct.

### 16.3 Cap Reached → Auto-Invalidate

When the counter hits the cap:
1. The current order is the last one to bind at offer price.
2. The next pre-flight returns the standard price (the `effective_price()` function checks the cap).
3. A BullMQ `offer-cap-reached` job fires:
- Writes `OfferAuditLog` (`AUTO_INVALIDATED`).
- Invalidates pricing cache.
- Fans out Socket.io updates to buyers, seller, admin.

### 16.4 Cap Decrement on Cancellation

If an order with offer-price items is cancelled, the cap counter is **decremented** so that a freed unit becomes available again:

```tsx
async cancelOrderRestoreOfferCap(order: Order) {
  for (const item of order.items.filter(i => i.offerPriceApplied)) {
    await this.valkey.decrby(`offer:claimed:${item.variantId}`, item.quantity);
    await this.prisma.variant.update({
      where: { id: item.variantId },
      data: { offerStockClaimed: { decrement: item.quantity } },
    });
  }
}
```

But **only** if the offer is still within its time window. If the offer has already ended, the cap counter is not restored — there’s no point freeing slots in a closed offer.

---

## 17. Refunds, Returns & Cancellations Across the Boundary

### 17.1 Full Refund

The buyer returns the item, regardless of whether the offer is still active.

```
Refund amount = OrderItem.unitPrice × quantity   (the bound price, not the current price)
```

The buyer always gets back exactly what they paid. The current state of the offer is irrelevant.

### 17.2 Partial Refund (One of Many Items)

```
Refund amount = OrderItem.unitPrice × refundedQty
```

Same rule. Per-line `unitPrice` is frozen.

### 17.3 Stars Earned on Offer Orders

Per the Checkout guide §20:
- `EARN` row writes after delivery + return window passed.
- Earn rate applies to `OrderItem.unitPrice` (what the buyer actually paid), not `unitStandardPrice`.
- This is fair: they bought it cheap, they earn stars on the cheap price.

### 17.4 If the Refund Crosses the Offer Boundary

Buyer ordered at offer price on 29 Apr; refunds on 5 May (offer long ended).

- Refund issued at `unitPrice` (Rs. 10,000) — the bound price.
- `offerStockClaimed` is **not** decremented (offer is over; the slot has no value).
- The offer’s reporting metrics for that period should be net-of-refunds — handled by the analytics view filtering on order status.

### 17.5 Cancellation Before Confirmation

If the order goes from `PENDING` → `EXPIRED` or `PAYMENT_FAILED`:
- No charge occurred → no refund needed.
- `offerStockClaimed` decremented if offer is still within window (§16.4).

---

## 18. Fraud Patterns & Defences

Real-world abuse patterns and their countermeasures.

### 18.1 Phantom-Discount SEO Gaming

**Pattern:** Seller sets `currentPrice = Rs. 50,000` and `offerPrice = Rs. 25,000` permanently — the offer never actually represents a true discount because the variant has never sold at the standard price.

**Defence:**
- Reject offers with `offerPrice >= 0.95 × historical median sale price`.
- Reject offers running >7 days (configurable).
- Track per-seller “offer fatigue” — if >80% of a seller’s variants are perpetually on offer, flag for admin review.

### 18.2 Offer Cycling

**Pattern:** Seller creates an offer, deletes it after 1 hour, creates a new one, repeating to keep a “Sale!” badge always visible.

**Defence:**
- Rate-limit offer create-or-delete actions per seller per variant per day.
- `OfferAuditLog` makes the pattern visible to admin.
- Automated rule: >3 create/delete cycles on the same variant in 24h triggers admin review.

### 18.3 Boundary-Edge Bid Sniping by Sellers

**Pattern:** Seller schedules an offer ending at a busy hour, then deletes it 30 seconds before end so that the last few buyers (who tapped expecting offer price) get standard price instead.

**Defence:**
- An offer cannot be deleted in the last 60 seconds before its scheduled end (validation block).
- An offer that has been deleted while orders were in-flight (between Place Order and inventory commit) honours the bound price unconditionally — seller cannot retroactively withdraw.
- Audit log reflects every attempt; pattern detection triggers seller fraud review.

### 18.4 Stock-Cap Exhaustion by Self

**Pattern:** Seller buys their own offer (via friend account) to exhaust the stock cap quickly, generating “sold out!” social proof.

**Defence:**
- Buyer-seller account linkage detection (shared phone, IP, payment method).
- Per-buyer offer purchase limits.
- Suspicious-pattern flagging in admin risk dashboard.

### 18.5 Velocity-Based Detection

Per Checkout guide §29, velocity counters in Valkey already exist for orders/hour and orders/day. Extend the counter set:

- `offer:velocity:{variantId}:hour` — orders/hour at offer price.
- Spikes >10× the variant’s prior baseline trigger admin alert (could be legitimate viral demand, could be fraud — admin reviews).

### 18.6 Where Fraud Defences Run

All in `RiskService` (Checkout guide §29). Pre-flight already calls it; the offer-specific rules are extensions of the existing scoring framework.

---

## 19. Reporting & Analytics

### 19.1 Per-Persona Reports

| Persona | Report | Source |
| --- | --- | --- |
| **Buyer** | “You saved Rs. X this month” (gamification) | `Σ (unitStandardPrice − unitPrice) × qty WHERE userId AND offerPriceApplied AND order CONFIRMED` |
| **Seller** | Offer campaign performance | §11.3 query, plus conversion/revenue uplift |
| **Admin** | Marketplace offer health | §12.5 |

### 19.2 The Single Truth Query

All three reports pull from the same `OrderItem` row set. There is no separate “offers report” table — the `offerPriceApplied`, `unitPrice`, `unitStandardPrice`, `offerEndsAtSnapshot`, `offerLabelSnapshot`, and `bindingTime` columns are sufficient.

### 19.3 Pre-Aggregation

For seller dashboards and admin reports at scale:

- Daily BullMQ job rolls `OrderItem` data into a `OfferDailyMetrics` materialised view.
- Per-variant per-day rows: units, revenue, savings, distinct buyers.
- Refresh nightly; view query is sub-100ms.

This is a Phase 2 optimisation — at launch (small data volume), the live aggregation in §11.3 is fast enough.

---

## 20. How Industry Giants Solve This

| Pattern | Amazon | Daraz/Lazada | Noon | Shopee | **Portal** |
| --- | --- | --- | --- | --- | --- |
| Bind price at PENDING insert | ✅ | ✅ | ✅ | ✅ | ✅ |
| Server clock authoritative | ✅ | ✅ | ✅ | ✅ | ✅ |
| Re-validate at pre-flight | ✅ | ✅ | ✅ | ✅ | ✅ |
| Honour offer through 3DS delay | ✅ | ✅ | ✅ | ✅ | ✅ |
| Lenient retry within order window | ✅ | ✅ | ✅ | ✅ | ✅ |
| Disable button in last ~2s | ✅ (Lightning Deals) | Partial | ✅ | ✅ | ✅ |
| “Claim now, checkout in 15 min” model | ✅ Lightning Deals | ❌ | ❌ | ❌ | Phase 2 |
| Snapshot both prices on OrderItem | ✅ | ✅ | ✅ | ✅ | ✅ |
| Scheduled cache invalidation | Custom infra | Custom infra | Custom infra | Custom infra | ✅ via BullMQ |
| Seller offer audit trail | ✅ | ✅ | ✅ | ✅ | ✅ via `OfferAuditLog` |
| Admin override tools | Internal | Internal | Internal | Internal | ✅ explicit |
| Buyer dispute view | Internal | Internal | Internal | Internal | ✅ admin surface |
| Live offer monitor (admin) | Internal | Internal | Internal | Internal | ✅ |
| Fraud detection on offer patterns | ML-based | Rules-based | Rules-based | Rules-based | ✅ rules at launch, ML later |

**Where Portal can be better than the incumbents:**
- **Real-time fan-out to all three personas via Socket.io** — most marketplaces poll seller hubs and admin panels. Portal pushes.
- **Forensic dispute view powered entirely by database** — no need to dig through logs.
- **Explicit admin override tools** rather than database surgery — auditable, safer, faster.

Amazon’s **Lightning Deals** with the explicit Claim button (giving 15-minute checkout grace) is a separate product. For Portal v1, the standard model is sufficient. Lightning-Deal-style claim mechanics can be added in Phase 2 if business demands.

---

## 21. Edge Cases

| Case | Handling |
| --- | --- |
| Seller edits `offerEndsAt` while an order is in flight | Bound order unaffected. Cache invalidation job rescheduled to new time. |
| Seller deletes offer while user is on checkout | Pre-flight rejects with `PRICE_CHANGED`. Checkout snapshot still shows old price for ~10 min (TTL); next refresh corrects. |
| Offer starts in the future (`offerStartsAt > NOW()`) | `effective_price()` returns `currentPrice` until start, then offer price. Two scheduled jobs: start, end. |
| Offer overlaps with seller’s vacation mode | Offer is suspended while seller is on vacation; resumes if vacation ends before `offerEndsAt`; `OfferAuditLog` records both transitions. |
| Variant deleted while offer active | Cascade: offer is treated as ended; `OfferAuditLog` records `DELETED`; affected carts notified. |
| Buyer in cart, offer has `offerStartsAt` in future, item added before start | Cart shows current price (correctly); when start fires, `cart:item:price_changed` updates the cart to offer price. |
| Two flash sales overlap in time on same variant | Schema permits one offer per variant. Validation rejects overlap. To “stack” sales, use coupons (separate system). |
| NTP outage causes server clock to drift | Prometheus alert at >100 ms; admin should freeze new-offer creation until clock is restored. |
| User in different timezone | Wire carries `+05:30`; user’s browser formats. The contract is in Sri Lankan time regardless of the user’s location. |
| Daylight savings (future markets) | UTC storage handles automatically; display layer converts. |
| Power outage during `offer-end` job | BullMQ persists jobs; job re-fires on Valkey reboot. Worst case the cache is stale by a few seconds — pre-flight catches it. |
| Seller offers `offerPrice = 0` or negative | Validation block: minimum allowed offer price is configurable (e.g., Rs. 1). |

---

## 22. Implementation Checklist

### Schema

- [ ]  `Variant`: add `offerPrice`, `offerStartsAt`, `offerEndsAt`, `offerStockCap`, `offerStockClaimed`, `offerLabel`, `offerCreatedBy`, `offerCreatedAt`, `offerLastEditedAt`.
- [ ]  `OfferAuditLog` table.
- [ ]  `OrderItem`: add `unitStandardPrice`, `offerPriceApplied`, `offerEndsAtSnapshot`, `offerLabelSnapshot`, `bindingTime`.
- [ ]  Indexes: `Variant(offerEndsAt)`, `Variant(sellerId, offerEndsAt)`, `OfferAuditLog(variantId, createdAt DESC)`, `OrderItem(offerPriceApplied, bindingTime)`.

### Database Functions

- [ ]  `effective_price(v Variant)` SQL function with `STABLE` qualifier.

### Backend

- [ ]  All pricing reads route through `effective_price()`.
- [ ]  Cart calculation, checkout calculation, place-order pre-flight: identical pricing path.
- [ ]  Place-order pre-flight uses raw SQL with `effective_price()` (not cache).
- [ ]  `OrderItem` insert captures `unitPrice`, `unitStandardPrice`, `offerPriceApplied`, `offerEndsAtSnapshot`, `offerLabelSnapshot`, `bindingTime` (= server `NOW()`).
- [ ]  BullMQ `offer-start` and `offer-end` delayed jobs with idempotent `jobId`.
- [ ]  BullMQ `offer-cap-reached` job triggered on counter equality.
- [ ]  Valkey Lua script for atomic offer-cap claim.
- [ ]  Smart-TTL caching for `pricing:variant:*`.
- [ ]  Socket.io fan-out: `cart:offer:ended`, `seller:offer:ended`, `admin:offer:ended`.
- [ ]  `OfferAuditLog` write on every CREATE / EDIT / DELETE / EXPIRED / AUTO_INVALIDATED / ADMIN_OVERRIDE.

### Buyer Frontend

- [ ]  PDP countdown timer driven by `serverTime + offerEndsAt`.
- [ ]  Cart row: offer badge, mini-countdown when <24h.
- [ ]  Cart Socket.io listener for `cart:offer:ended` → banner + Place Order disable until ack.
- [ ]  Checkout: 5-min countdown banner; auto-disable Place Order in last 2s.
- [ ]  Order details: “You saved Rs. X” line from snapshot.
- [ ]  Place Order error handling for `PRICE_CHANGED` with detailed modal.

### Seller Hub

- [ ]  Offer creation form with mandatory confirmation step naming local TZ explicitly.
- [ ]  Offer edit/delete with validation rules (no shortening within 60s of end, no price increases).
- [ ]  Live offer dashboard panel with Socket.io updates.
- [ ]  Per-order view shows binding time, offer label, and seller payout breakdown.
- [ ]  Notification preferences for offer events.
- [ ]  Analytics tab with per-campaign metrics.

### Admin Panel

- [ ]  Live offer monitor at `/admin/offers/live` with `admin:offers` Socket.io subscription.
- [ ]  Order details (admin) with full pricing-and-payment timeline.
- [ ]  Override tools: extend offer, honour expired offer (partial refund), force-end offer, freeze seller offer creation.
- [ ]  Offer moderation queue (if pre-approval mode enabled).
- [ ]  Cross-marketplace offer reports.
- [ ]  Fraud-pattern dashboards.

### Operations

- [ ]  NTP via `chrony` with Prometheus drift alert.
- [ ]  Reconciliation job: Valkey vs Postgres counters.
- [ ]  Daily fraud-pattern scan job.
- [ ]  Documentation of `OfferAuditLog` retention policy with legal review.

### Testing

- [ ]  Boundary tests for all four scenarios in §8.
- [ ]  Race-condition test for `offerStockCap` (1000 concurrent place-orders, only N succeed).
- [ ]  Idempotency test: same place-order request twice, only one binding.
- [ ]  Cache invalidation test: assert no stale price returned past `offerEndsAt`.
- [ ]  Refund test: refund amount equals bound price, not current price.
- [ ]  Audit-log completeness test: every offer transition produces a row.
- [ ]  Cross-persona Socket.io fan-out test.

---

## 23. Anti-Patterns to Avoid

1. **Binding price at add-to-cart.** Opens unlimited gaming; no major marketplace does this.
2. **Trusting client clock for offer validity.** Trivially gameable.
3. **Trusting application-server clock.** Drift between instances produces inconsistent pricing.
4. **Reading offer price from cache during pre-flight.** The cache is for views; the contract talks to the database.
5. **Allowing sellers to silently raise the offer price.** Bait-and-switch surface; block at validation.
6. **Allowing offer deletion in the last seconds.** Sniping vector; block within 60s of end.
7. **Computing `OrderItem.unitPrice` from the live variant after order time.** The bound price must be frozen on the order line.
8. **Recomputing seller payouts at payout time.** Same issue — freeze at order time on `SubOrder`.
9. **No `OfferAuditLog`.** Disputes become unresolvable. Every offer change must leave a trail.
10. **Cache TTL longer than time-to-offer-end.** Smart TTL (clamp to boundary) is mandatory.
11. **No scheduled invalidation job.** Smart TTL alone gives up to 60s of staleness; the scheduled job pins it to the exact second.
12. **Only one notification persona.** Buyer-only notifications leave seller and admin blind. All three must be informed.
13. **Refunding at current price instead of bound price.** Customer fraud surface — they buy cheap, return after offer ends, get refunded at full price.
14. **Sharing the `currentPrice` field as both standard and offer price.** Use distinct columns; never overwrite the standard price when an offer starts.
15. **Letting Stars earn on the inflated standard price for offer orders.** Earn on actual paid price (`unitPrice`), not `unitStandardPrice`.
16. **No timezone confirmation step for sellers.** The single most common seller dispute, almost always preventable.
17. **Manual database edits as admin override mechanism.** Use explicit tools; every override produces an audit row.
18. **Offer stock cap counter only in Valkey.** Eviction = cap is forgotten. Counter must mirror to Postgres.
19. **Letting velocity counters live forever.** TTL them per window; storage scales linearly with active users otherwise.
20. **No fraud rules at launch.** Adding them after the first abuse incident is always reactive. Even basic rules are better than none.

---

## 24. API Contract Summary

The endpoints touched by the offer system. Most are extensions of existing endpoints from the cart, checkout, seller-hub, and admin guides; the offer-specific ones are bolded.

### Buyer

| Method | Path | Effect |
| --- | --- | --- |
| `GET` | `/v1/products/:id` | Returns product + active offer + `serverTime` for countdown |
| `GET` | `/v1/cart` | Returns cart view with current offer state per line |
| `POST` | `/v1/checkout/place` | Pre-flight runs `effective_price()`, binds at PENDING insert |
| `GET` | `/v1/orders/:id` | Returns order with offer snapshots per line |

### Seller

| Method | Path | Effect |
| --- | --- | --- |
| **`POST`** | **`/v1/seller/variants/:id/offers`** | **Create offer; schedule BullMQ jobs; write audit** |
| **`PATCH`** | **`/v1/seller/variants/:id/offers`** | **Edit offer (with validation rules); reschedule jobs; write audit** |
| **`DELETE`** | **`/v1/seller/variants/:id/offers`** | **Delete offer (blocked in last 60s); cancel jobs; write audit** |
| `GET` | `/v1/seller/offers/dashboard` | Live offer panel data (cached 30s) |
| `GET` | `/v1/seller/offers/:variantId/analytics` | Per-campaign analytics |

### Admin

| Method | Path | Effect |
| --- | --- | --- |
| `GET` | `/v1/admin/offers/live` | Live offer monitor data |
| `GET` | `/v1/admin/orders/:id` | Includes full pricing-and-payment timeline |
| **`POST`** | **`/v1/admin/offers/:variantId/extend`** | **Extend offer end time; reschedule; audit** |
| **`POST`** | **`/v1/admin/orders/:orderId/items/:itemId/honour-expired-offer`** | **Issue partial refund equal to standard − offer; audit** |
| **`POST`** | **`/v1/admin/offers/:variantId/force-end`** | **Set `offerEndsAt = NOW()`; immediate invalidation; audit** |
| **`POST`** | **`/v1/admin/sellers/:sellerId/freeze-offer-creation`** | **Block seller from creating new offers; audit** |
| **`POST`** | **`/v1/admin/offers/:variantId/approve`** | **Approve offer (if approval mode on); audit** |
| **`POST`** | **`/v1/admin/offers/:variantId/reject`** | **Reject offer with reason; audit** |
| `GET` | `/v1/admin/reports/offers` | Cross-marketplace offer analytics |

All admin endpoints require admin permission `OFFER_MANAGE` and write to `OfferAuditLog` and `OrderEvent` as appropriate.

---

## 25. Three Rules to Remember

> **Rule 1 — The binding moment is the PENDING `Order` insert.**
Everything before is preview; everything after is execution. Pre-flight runs `effective_price()` inside the same Postgres transaction as the order insert; the bound price is snapshotted on `OrderItem` and is immutable.
> 
> 
> **Rule 2 — The PostgreSQL `NOW()` is the only authoritative clock.**
> Application-server clocks are advisory. Client clocks are decorative. Every pricing decision goes through `effective_price()` which evaluates `NOW()` from the one Postgres process.
> 
> **Rule 3 — The cache must never outlive the offer, and every persona must learn about offer state changes within seconds.**
> Smart TTL plus scheduled BullMQ invalidation plus Socket.io fan-out to `user:{userId}`, `seller:{sellerId}`, and `admin:offers` rooms keeps every view (buyer cart, seller dashboard, admin monitor) consistent and current.
> 

Apply these three and the 11:59 PM problem is fully handled, dispute-defensible, and consistent across all three personas.

---

> **Document version:** 1.0 — Offer Price Validity & Time-Boundary Handling
**Status:** Ready for review and implementation.
**Companion documents:** Cart Page Production Architecture · Checkout Page Production Architecture · Real-Time Implementation Guide v3 · Infrastructure & Architecture Master Guide v2
**Next document candidates:** Coupon Engine Deep-Dive · Flash Sale Operations Playbook · Seller Hub Architecture · Admin Panel Architecture
>