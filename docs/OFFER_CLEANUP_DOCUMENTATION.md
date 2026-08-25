# Offer Cleanup System — Documentation

## Overview

Offer prices on products are time-bounded. A seller sets `offerValidFrom` / `offerValidTo` dates when creating an offer. When those dates pass, the offer must:

1. Stop appearing to buyers (correct display)
2. Be cleared from the database (clean state)
3. Be logged for audit purposes (traceability)

This system implements **lazy cleanup** — expired offers are detected and cleaned the first time any marketplace API reads a product after the offer expires. No background job or cron is needed for correctness; buyers always see the right data, and the database is cleaned organically as products are viewed.

---

## How It Works

```
Buyer calls any marketplace API
        │
        ▼
Product(s) fetched from DB (includes offer fields)
        │
        ▼
OfferCleanupService runs
        │
        ├── Is offer expired? (offerValidTo < now)
        │        │
        │        ├── YES → updateMany (conditional WHERE prevents race)
        │        │              │
        │        │              ├── count = 0 → another request already cleaned it, skip
        │        │              └── count > 0 → INSERT OfferAuditLog
        │        │
        │        └── NO  → skip (no DB write)
        │
        ▼
Response built with date-checked offer data
(getOfferPrice / mapSingleDetails / mapVariableDetails all date-check independently)
```

---

## Architecture

### Files

```
src/marketplace/
  helpers/
    offer.helpers.ts              ← isOfferActive(), isOfferExpired() — pure functions
    product.helpers.ts            ← PRODUCT_LIST_INCLUDE, getOfferPrice (date-checked)
  services/
    offer-cleanup.service.ts      ← OfferCleanupService (runForProduct, runForList)
    marketplace.service.ts        ← calls runForProduct on detail, runForList on lists
    home.service.ts               ← calls runForList on all product endpoints
  marketplace.module.ts           ← registers and exports OfferCleanupService

prisma/schema.prisma              ← OfferAuditLog model
```

---

## Database Schema

### OfferAuditLog

```prisma
model OfferAuditLog {
  id             String    @id @default(cuid())
  productId      String                          // Product.id (internal CUID)
  variantId      String?                         // null for SINGLE, ProductVariant.id for VARIABLE
  offerPrice     Decimal   @db.Decimal(10, 2)   // What the offer price was
  originalPrice  Decimal   @db.Decimal(10, 2)   // Regular price at time of cleanup
  offerValidFrom DateTime?                       // When the offer started (null = no start restriction)
  offerValidTo   DateTime?                       // When the offer ended
  clearedAt      DateTime  @default(now())       // When cleanup ran
  clearedBy      String                          // EXPIRED_ON_READ | SELLER_REMOVED | ADMIN_REMOVED

  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@index([productId])
  @@map("offer_audit_logs")
}
```

**`clearedBy` values:**

| Value | Meaning |
|---|---|
| `EXPIRED_ON_READ` | Offer expired naturally, cleared on first marketplace read |
| `SELLER_REMOVED` | Seller manually removed the offer (future — seller hub) |
| `ADMIN_REMOVED` | Admin forcibly removed the offer (future — admin tools) |

---

## Helper Functions

### `src/marketplace/helpers/offer.helpers.ts`

#### `isOfferActive(validFrom, validTo, now)`

```typescript
function isOfferActive(validFrom: Date | null, validTo: Date | null, now: Date): boolean
```

Returns `true` if an offer should be shown to a buyer right now.

| Condition | Result |
|---|---|
| `validFrom = null, validTo = null` | `true` — no date restrictions, always active |
| `validFrom > now` | `false` — offer hasn't started yet (SCHEDULED) |
| `validTo < now` | `false` — offer has expired |
| `validFrom <= now <= validTo` | `true` — offer is within its active window |

Used by: `getOfferPrice`, `mapSingleDetails`, `mapVariableDetails`

#### `isOfferExpired(validTo, now)`

```typescript
function isOfferExpired(validTo: Date | null, now: Date): boolean
```

Returns `true` only when the offer has a definite end date that has already passed.

| Condition | Result |
|---|---|
| `validTo = null` | `false` — no end date, offer never expires |
| `validTo < now` | `true` — offer has expired, cleanup should run |
| `validTo >= now` | `false` — offer is still valid or ends in the future |

Used by: `OfferCleanupService` to decide whether to fire DB cleanup.

> **Why two separate functions?**
> `isOfferActive` is for **display** — covers both not-started and expired cases.
> `isOfferExpired` is for **cleanup** — only expired offers are cleaned. Not-yet-started offers are left intact in the DB so they can become active later.

---

## OfferCleanupService

### `src/marketplace/services/offer-cleanup.service.ts`

#### `runForProduct(product: any): Promise<void>`

Used by the **product detail** endpoint. Has full access to all variant data.

- Checks every variant for expiry (not just the cheapest one)
- Mutates the in-memory `product` object after DB cleanup so the same request returns clean data without a re-fetch
- Runs cleanup operations sequentially (only one product, typically few variants)

**For SINGLE products:**
```
sp.hasOfferPrice = true AND isOfferExpired(sp.offerValidTo) → clearSingleProductOffer
```

**For VARIABLE products:**
```
for each variant:
  variant.offerPrice != null AND isOfferExpired(variant.offerValidTo) → clearVariantOffer
```

#### `runForList(products: any[]): Promise<void>`

Used by all **list** endpoints. Works on whatever data is available in `PRODUCT_LIST_INCLUDE`.

- Collects all cleanup tasks across all products into a single `Promise.all` — runs in parallel
- Does **not** mutate in-memory objects (not needed — `getOfferPrice` date-checks at display time)
- Early exit if no expired offers found (zero DB queries in the happy path)

**Coverage limitation for VARIABLE products:**
`PRODUCT_LIST_INCLUDE` fetches only the cheapest enabled variant (`take: 1`). If only the cheapest variant is checked from list data, other expired variants are caught the next time the product detail page is viewed. This is an acceptable trade-off — removing `take: 1` would fetch all variants for every product in every list query, which is expensive.

#### Race Condition Handling

Both `clearSingleProductOffer` and `clearVariantOffer` use `updateMany` with a conditional `WHERE` clause:

```sql
-- For SINGLE:
UPDATE single_products
SET hasOfferPrice = false, offerPrice = null, offerValidFrom = null, offerValidTo = null, discountPercentage = null
WHERE id = ? AND hasOfferPrice = true AND offerValidTo < now()

-- For VARIABLE variant:
UPDATE product_variants
SET offerPrice = null, offerValidFrom = null, offerValidTo = null, discountPercentage = null
WHERE id = ? AND offerPrice IS NOT NULL AND offerValidTo < now()
```

`updateMany` returns `{ count: N }`. The `OfferAuditLog` entry is only created if `count > 0` — meaning only the request that actually performed the update writes the audit log. All other concurrent requests silently skip. This guarantees:

- Exactly one audit log entry per expiry event
- No duplicate DB writes under concurrent load
- No locks or transactions needed

---

## Display Correctness

Offer date-checking happens at **two independent layers**:

### Layer 1 — `getOfferPrice` (list cards)

```typescript
// product.helpers.ts
export function getOfferPrice(product: any, now = new Date()): number | null {
    // SINGLE: checks hasOfferPrice + offerValidFrom + offerValidTo
    // VARIABLE: finds first variant with active offer (checks dates)
}
```

Called by `mapToListItem` which is used by every list endpoint. Even if the DB hasn't been cleaned yet (first request after expiry), the list card shows no offer price.

### Layer 2 — `mapSingleDetails` / `mapVariableDetails` (product detail)

```typescript
// marketplace.service.ts
const offerActive =
    sp.hasOfferPrice &&
    sp.offerPrice != null &&
    isOfferActive(sp.offerValidFrom ?? null, sp.offerValidTo ?? null, now);
```

After `runForProduct` mutates the in-memory object, `offerActive` is `false` for expired offers. Also handles **not-yet-started** offers (`offerValidFrom > now`) which are not cleaned but must not appear in the response.

---

## API Coverage

| Endpoint | Cleanup Method | Scope |
|---|---|---|
| `GET /marketplace/products/:id` | `runForProduct` | Full product — all variants, in-memory mutation |
| `GET /marketplace/products` | `runForList` | Page of products — cheapest variant only |
| `GET /marketplace/products/:id/related` | `runForList` | Up to 12 products |
| `GET /marketplace/sellers/:id/products` | `runForList` | Paginated seller products |
| `GET /marketplace/home` — new arrivals | `runForList` | Up to N products |
| `GET /marketplace/home` — deals | `runForList` | Already date-filtered at query level, cleanup for safety |
| `GET /marketplace/home` — by category | `runForList` | Up to N products |
| `GET /marketplace/home` — recently viewed | `runForList` | Filtered views only |
| `GET /marketplace/home` — trending | `runForList` | Up to N products |
| `GET /marketplace/home` — wholesale highlights | `runForList` | Wholesale only (no offers, no-op) |
| `GET /marketplace/home` — batch get | `runForList` | Guest recently-viewed batch |

**Not covered (by design):**

| Endpoint | Reason |
|---|---|
| `GET /partners/ecommerce/products/:id` | Seller management interface — sellers must see their own expired offer data to know what was set. Silently clearing it is the wrong UX. |
| `GET /cart` | Cart already date-checks at read time. Cart items are not cleaned (user may re-activate offer or wait). |

---

## What Gets Cleared

### SINGLE product (`single_products` table)

| Field | Cleared to |
|---|---|
| `hasOfferPrice` | `false` |
| `offerPrice` | `null` |
| `offerValidFrom` | `null` |
| `offerValidTo` | `null` |
| `discountPercentage` | `null` |

### VARIABLE product variant (`product_variants` table)

| Field | Cleared to |
|---|---|
| `offerPrice` | `null` |
| `offerValidFrom` | `null` |
| `offerValidTo` | `null` |
| `discountPercentage` | `null` |

> `ProductVariant` has no `hasOfferPrice` boolean — offer presence is determined by `offerPrice != null`.

---

## Offer States

| State | `offerValidFrom` | `offerValidTo` | `isOfferActive` | `isOfferExpired` | Action |
|---|---|---|---|---|---|
| Always active | `null` | `null` | `true` | `false` | Show offer, never clean |
| Active (in window) | `<= now` | `>= now` | `true` | `false` | Show offer, never clean |
| Scheduled (future) | `> now` | any | `false` | `false` | Hide offer, do NOT clean |
| Expired | any | `< now` | `false` | `true` | Hide offer, clean DB, write audit log |

---

## Limitations

1. **List view covers only 1 variant per VARIABLE product** — The cheapest enabled variant is the only one checked in list endpoints due to `take: 1` in `PRODUCT_LIST_INCLUDE`. Other expired variants on the same product are caught the next time the detail page is viewed.

2. **No real-time notification** — When an offer expires mid-session (buyer has product page open in browser), they see the expired offer until they refresh. This is a frontend caching limitation, not fixable server-side.

3. **List display relies on two layers** — `getOfferPrice` date-checks at display time so the response is always correct even before the DB is cleaned. The cleanup is for DB hygiene, not display correctness.

4. **Seller sees stale data until buyer triggers cleanup** — If no buyer views the product after expiry, the seller hub still shows the expired offer data. This is intentional (sellers need to see what was set), but the data will be cleared the next time a buyer views the product on the marketplace.

---

## Future Improvements

Per `offer.md` architecture:

- **BullMQ delayed job**: When an offer is created/updated with an `offerValidTo` date, schedule a BullMQ job to fire at exactly that timestamp. The job runs `clearSingleProductOffer` / `clearVariantOffer` once, precisely on time — zero reads required, one guaranteed write.
- **Socket.io fan-out**: Notify connected buyers/sellers in real time when an offer expires.
- **`OfferAuditLog` admin UI**: Let admins browse the full history of all offer changes across all products.
- **`SELLER_REMOVED` / `ADMIN_REMOVED` entries**: When the seller updates their price or an admin overrides an offer, write to `OfferAuditLog` with the appropriate `clearedBy` value.
- **`offerStockCap`**: Limit offer to N units (track sold count, auto-expire when cap is hit).

The lazy cleanup implemented here is **Phase 1**. The BullMQ approach from `offer.md` is the long-term upgrade path and can be added without removing any of the existing cleanup logic — the lazy cleanup acts as a safety net even after BullMQ is in place.
