# Business Configuration Variables (.env Maintenance)

**Last Updated:** August 15, 2026  
**Purpose:** Document what business/operational settings we maintain through .env file

---

## Application environment

### `NODE_ENV`

**What it does:** Selects the application environment used across the Nest API (Swagger, Sentry environment tag, log format, health meta).

**Possible values:**

| Value | Use |
|-------|-----|
| `development` | Local machine — Swagger on, pretty logs |
| `staging` | Staging host — no Swagger, JSON logs, Sentry env=`staging` |
| `production` | Production host — no Swagger, JSON logs, lower Sentry sample rate |

**Default:** `development` when unset or unrecognized (e.g. `test`).

**Code:** `src/common/config/app-environment.ts` — use `getAppEnvironment()`, `isDevelopment()`, `isStaging()`, `isProduction()`, `isDeployed()`.

**Example:**
```env
# Local
NODE_ENV=development

# Staging (Coolify)
NODE_ENV=staging

# Production (Coolify)
NODE_ENV=production
```

---

## Overview

This document describes environment variables that control **business logic & policies** (not infrastructure/secrets). Each variable explains:
- **What it does** — The business purpose
- **Current value** — What we use today
- **What it controls** — Affected features/users
- **Possible values** — Range of values we could use

---

## Authentication & Session Management

### `JWT_EXPIRES_IN`

**What it does:** How long authentication tokens are valid (before user must login again)

**Current value:** `7d` (7 days)

**What it controls:**
- Session duration for sellers and buyers
- After 7 days, user must login again
- Affects user convenience vs security

**Possible values:**
| Value | Duration | Use Case | Security |
|-------|----------|----------|----------|
| `1h` | 1 hour | High security, banking apps | Very secure (annoying) |
| `24h` | 1 day | Standard e-commerce | Good balance |
| `7d` | 7 days | Current - user friendly | Medium risk |
| `30d` | 30 days | Extended (not recommended) | Lower security |

**Example:**
```
User logs in: Aug 5, 10:00 AM
Token expires: Aug 12, 10:00 AM (7 days later)
After expiry: User must login again
```

**When to change:**
- Security incident → decrease to `1h`
- Users complaining frequent logins → increase to `14d`
- Mobile app (need longer) → increase to `14d`
- High-security requirement → decrease to `1h`

**Recommendation:** Keep at `7d` - good balance for e-commerce

---

## OTP (One-Time Password) Settings

### `OTP_EXPIRES_IN_SECONDS`

**What it does:** How long OTP codes are valid (for email/SMS verification)

**Current value:** `300` (5 minutes)

**What it controls:**
- OTP validity window for verification
- User must enter code within this time
- Longer = easier for users, higher security risk

**Possible values:**
| Seconds | Duration | Use Case |
|---------|----------|----------|
| 60 | 1 minute | Very strict (user frustration) |
| 180 | 3 minutes | Fast verification |
| 300 | 5 minutes | Current - balanced |
| 600 | 10 minutes | Generous (higher risk) |
| 900 | 15 minutes | Very generous |

**Example flow:**
```
User requests OTP: 10:00 AM
OTP sent: "123456" (valid until 10:05 AM)
User enters code at 10:04 AM: ✅ Accepted
User enters code at 10:06 AM: ❌ Expired
```

**When to change:**
- Users missing verification window → increase to 600
- SMS delivery slow → increase to 600
- High fraud rate → decrease to 180
- Users complaining about rush → increase to 600

**Recommendation:** Keep at 300 (5 min) - standard for SMS

---

### `OTP_RESEND_COOLDOWN`

**What it does:** Waiting period between OTP resend requests (prevents spam)

**Current value:** `60` (60 seconds)

**What it controls:**
- User must wait 60 seconds before requesting new OTP
- Prevents attackers from spamming SMS requests
- Protects against DoS attacks

**Possible values:**
| Seconds | Wait Time | Use Case |
|---------|-----------|----------|
| 30 | 30 seconds | Impatient users |
| 60 | 1 minute | Current - balanced |
| 120 | 2 minutes | Strict (prevents spam) |
| 300 | 5 minutes | Very strict |

**Example:**
```
Request 1: 10:00:00 AM - OTP sent
Request 2: 10:00:30 AM - "Wait 30 more seconds"
Request 3: 10:01:00 AM - New OTP sent ✅
```

**When to change:**
- Users complaining too strict → decrease to 30
- High SMS spam/abuse → increase to 180
- Protect against brute force → increase to 120

**Recommendation:** Keep at 60 - prevents abuse, reasonable wait

---

## Email Configuration

### `MAIL_FROM`

**What it does:** Email sender name and address shown in emails

**Current value:** `"Portal Verification <verification@portal.lk>"`

**What it controls:**
- Sender name appearing in buyer's inbox
- Affects email credibility/trust
- Example: Shows as "Portal Verification" in email client

**Format:** `"Display Name <email@domain>"`

**Possible values:**
| Value | Use | Professional |
|-------|-----|--------------|
| `"Portal Support <support@portal.lk>"` | General support | ✅ |
| `"Portal Verification <noreply@portal.lk>"` | OTP/security | ✅ |
| `"Portal Orders <orders@portal.lk>"` | Order updates | ✅ |
| `"Portal Team <hello@portal.lk>"` | General | ✅ |

**Example received email:**
```
From: Portal Verification <verification@portal.lk>
Subject: Verify your email
Body: Your OTP code is 123456
```

**When to change:**
- Rebranding company name → update sender
- Different email for different purposes → use multiple
- Recipients marking as spam → change sender
- Need white-label solution → change display name

**Recommendation:** Current value is good for OTP/verification emails

---

## Wishlist & Favorites

### `WISHLIST_MAX_ITEMS`

**What it does:** Maximum number of items a user can add to wishlist

**Current value:** `500` (500 items per user)

**What it controls:**
- Wishlist size limit per buyer
- Prevents storage bloat from one user
- After 500, user must remove items to add more

**Possible values:**
| Items | Use Case | Buyer Impact |
|-------|----------|--------------|
| 50 | Very restricted | User frustration |
| 100 | Conservative | Typical use |
| 500 | Current - generous | Comfortable |
| 1000 | Very generous | Hoarding risk |
| Unlimited | Not recommended | Storage/performance risk |

**Real usage:**
```
User 1: 50 items (typical active shopper)
User 2: 150 items (power user)
User 3: 500 items (max limit reached)
```

**Why we limit:**
- Prevents one user from bloating database
- Performance: large wishlists = slow load
- Encourages users to clean up old items
- Storage cost

**When to change:**
- Users hitting limit complaint → increase to 1000
- Database/performance issues → decrease to 200
- Analyze user behavior → adjust based on data
- Most users at 200 items → keep limit at 500

**Recommendation:** Current 500 is good - allows generous favorites without performance risk

---

## Seller & Order Management

### `DEFAULT_COUNTRY_CODE`

**What it does:** Default country for the marketplace

**Current value:** `LK` (Sri Lanka)

**What it controls:**
- Seller registration location
- Buyer delivery address filtering
- Currency display (LKR)
- Phone number format validation

**Possible values:**
- `LK` - Sri Lanka (current)
- `IN` - India (if expanding)
- `US` - United States (if expanding)
- Any ISO 3166-1 alpha-2 country code

**When to change:**
- Expanding to new primary market
- Opening regional marketplace

---

### `SELLER_ACCEPT_DAYS`

**What it does:** How many days sellers have to accept/reject an order

**Current value:** `1` (1 day)

**What it controls:**
- Order acceptance deadline
- After this time, order auto-expires if not accepted
- Buyers see estimated delivery based on this

**Possible values:**
| Days | Use Case |
|------|----------|
| 1 | Fast-moving marketplace (current) |
| 2 | Flexible for sellers |
| 3 | Very flexible, slower delivery expectation |

**Business logic:**
- Order placed at 10:00 AM
- Seller must accept by 10:00 AM next day
- If not accepted → Order expires & stock restored

**When to change:**
- Sellers complaining deadline too tight → increase to 2
- Need faster fulfillment → keep at 1
- Seasonal peak (holiday) → increase to 2-3

---

### `SELLER_SHIP_DAYS`

**What it does:** How many days sellers have to ship after accepting order. This controls the deadline for `PROCESSING` → seller must click "Ready to Ship" within this many days or the order auto-expires.

**Current value:** `3` (3 days after acceptance)

**What it controls:**
- Deadline for seller to mark order as `READY_TO_SHIP` from `PROCESSING`
- Buyers see "ships by [date]" message based on this
- `PROCESSING` orders past this deadline → `EXPIRED` (stock restored)
- `READY_TO_SHIP` has no auto-expiry — it stays in `READY_TO_SHIP` until Koombiyo picks it up

**Possible values:**
| Days | Use Case |
|------|----------|
| 1 | Express fulfillment |
| 2 | Standard (good balance) |
| 3 | Flexible (current) |
| 5 | Very flexible (slower) |

**Example timeline:**
```
Day 1: Order placed
Day 2: Seller accepts (within 1 day deadline)
Day 5: Seller must click Ready to Ship (within 3 days)
  - If not clicked → EXPIRED, stock restored
  - If clicked → READY_TO_SHIP (stays here until Koombiyo picks up)
Day 8: If clicked on Day 5, Koombiyo picks up whenever they come
  - No auto-revert or expiry from READY_TO_SHIP
```

**When to change:**
- Sellers can't fulfill in time → increase to 5
- Want faster delivery promise → decrease to 2
- Seasonal crunch → increase temporarily

---

### `DELIVERY_DAYS`

**What it does:** Estimated delivery time from shipping to buyer receiving package

**Current value:** `3` (3 days)

**What it controls:**
- "Estimated delivery" shown to buyers
- Used for return/refund deadlines
- Customer expectation setting

**Possible values:**
| Days | Use Case |
|------|----------|
| 1 | Express/same-day (premium) |
| 2 | Fast delivery |
| 3 | Standard (current) |
| 5 | Slower regions |
| 7 | Remote/international |

**Example:**
```
Order placed: Aug 5
Ships by: Aug 8 (5 + 3 days)
Arrives by: Aug 11 (8 + 3 days)
Return deadline: Sep 11 (30 days from purchase)
```

**When to change:**
- Partnering with faster courier → decrease to 2
- Expanding to remote areas → increase to 5
- Peak season (slower) → increase to 5

---

## Shipping Rates

### `SHIPPING_BASE_FEE`

**What it does:** Base shipping cost for all orders (in LKR)

**Current value:** `500` (500 LKR)

**What it controls:**
- Minimum shipping charge
- Applied to all orders regardless of weight

**What it includes:**
- Packaging & pickup
- First 1kg weight (see SHIPPING_BASE_WEIGHT_KG)

**Possible values:**
| Fee | Market Position |
|-----|-----------------|
| 300 | Aggressive pricing (low margin) |
| 500 | Current - competitive |
| 700 | Premium service |
| 1000 | Express/priority |

**When to change:**
- Negotiated better rates with courier → decrease to 400
- Fuel/inflation increases → increase to 600
- Competitor analysis shows too high → decrease to 450

---

### `SHIPPING_BASE_WEIGHT_KG`

**What it does:** Weight included in base shipping fee

**Current value:** `1` (1 kilogram)

**What it controls:**
- Orders ≤ 1kg pay only base fee
- Orders > 1kg pay base fee + additional per-kg charge

**Possible values:**
- `0.5` - Small items only
- `1` - Current (standard)
- `2` - Generous (encourages larger orders)

**Example calculation:**
```
Base fee: 500 LKR (includes up to 1kg)
Order weight: 3kg
Extra weight: 3kg - 1kg = 2kg
Fee per extra kg: 125 LKR
Total: 500 + (2 × 125) = 750 LKR
```

**When to change:**
- Want to encourage bulk orders → increase to 2kg
- Margins too low on light items → decrease to 0.5kg

---

### `SHIPPING_FEE_PER_KG`

**What it does:** Additional shipping cost per kilogram over base weight

**Current value:** `125` (125 LKR per kg)

**What it controls:**
- Cost for each kg beyond SHIPPING_BASE_WEIGHT_KG
- Heavy orders cost progressively more

**Possible values:**
| Fee | Business Model |
|-----|----------------|
| 50 | Aggressive (low margin) |
| 100 | Competitive |
| 125 | Current |
| 150 | Premium |
| 200 | Very expensive |

**Real examples:**
```
1kg item:     500 LKR (base)
2kg item:     625 LKR (500 + 125)
5kg item:    1000 LKR (500 + 4×125)
10kg item:   1625 LKR (500 + 9×125)
```

**When to change:**
- Courier increases per-kg rate → increase to 150
- Want to encourage larger orders → decrease to 100
- Competition is cheaper → decrease to 110

---

## Payment & Commission

### `CARD_PAYMENT_FEE_RATE`

**What it does:** Card processing fee percentage (charged to seller)

**Current value:** `2.5` (2.5%)

**What it controls:**
- Seller receives 97.5% of order value (for card payments)
- Platform keeps 2.5%
- Example: 1000 LKR order → Seller gets 975 LKR

**Possible values:**
| Rate | Card Processor | Margin Impact |
|------|----------------|--------------|
| 1.5% | Premium processor | Higher seller payout |
| 2.0% | Good rate | Competitive |
| 2.5% | Current - standard | Balanced |
| 3.5% | High rate | Lower seller payout |

**When to change:**
- Negotiated better processor rate → decrease to 2.0%
- Switched to expensive processor → increase to 3.0%
- Want to attract sellers → decrease to 2.0%

---

### `PAYOUT_HOLD_DAYS`

**What it does:** Days to hold payout after order shipment (protects against chargebacks)

**Current value:** `5` (5 days)

**What it controls:**
- When sellers receive their money
- Risk mitigation against buyer disputes
- Cash flow delay for sellers

**Timeline example:**
```
Order shipped: Aug 5
Hold period: 5 days
Payout available: Aug 10 (seller can withdraw)
```

**Possible values:**
| Days | Risk Profile | Seller Impact |
|------|--------------|--------------|
| 0 | High risk | Immediate payout (happy sellers) |
| 3 | Medium risk | Good balance |
| 5 | Current - safe | Acceptable wait |
| 7 | Very safe | Sellers frustrated |
| 14 | Match return window | Very safe (but painful) |

**Why we do this:**
- Buyers can file chargeback during this window
- If chargeback, platform deducts from held payout
- Protects platform from fraud

**When to change:**
- Too many chargebacks → increase to 7
- Sellers leaving → decrease to 3
- New seller attraction campaign → decrease to 3

---

## Return & Refund Policy

### `COD_MAX_VALUE`

**What it does:** Maximum order value allowed for Cash on Delivery (COD)

**Current value:** `4999` (4,999 LKR max)

**What it controls:**
- Orders ≤ 4,999 LKR → COD available
- Orders > 4,999 LKR → Card payment only

**Why limit exists:**
- Courier won't carry huge amounts of cash
- Risk of theft/loss on high-value orders
- Card payment more secure for large amounts

**Possible values:**
| Value | Risk Level | Seller Impact |
|-------|-----------|--------------|
| 2000 | Very conservative | Many large orders require card |
| 5000 | Current - balanced | Flexible for most sellers |
| 10000 | Aggressive | High courier risk |
| No limit | Very risky | Not recommended |

**Example:**
```
3000 LKR order → COD available ✅
5000 LKR order → Card payment only ❌
```

**When to change:**
- High-value order fraud → decrease to 2000
- Sellers want more COD orders → increase to 7500
- Courier complains about cash → decrease to 3000

---

### `DEFAULT_DELIVERY_LOCATION`

**What it does:** Default city for delivery cost estimation

**Current value:** `Colombo Fort` (capital city)

**What it controls:**
- Used when buyer hasn't entered delivery address
- Affects displayed shipping cost
- Updated when buyer enters their address

**Possible values:**
- `Colombo Fort` - Capital (fastest delivery)
- `Colombo` - General Colombo area
- `Kandy` - Central highlands
- `Galle` - Southern coast
- Any major city in the country

**When to change:**
- Moving headquarters to different city → update
- Most orders ship to different city → change
- Regional expansion → update

---

## Account Management

### `REMINDER_COOLDOWN_DAYS`

**What it does:** Waiting period after account deletion request

**Current value:** `0` (no waiting, for testing)

**What it controls:**
- Days user must wait after requesting deletion
- Protects against accidental deletion
- Gives user time to cancel request

**Possible values:**
| Days | Compliance | User Experience |
|------|-----------|-----------------|
| 0 | Not GDPR-compliant | Risky (immediate deletion) |
| 7 | GDPR-recommended | Good balance |
| 14 | Very conservative | Better protection |
| 30 | Maximum | Very safe |

**Real-world example:**
```
Aug 5: User requests account deletion
Aug 5-12: 7-day waiting period
Aug 12: Account deleted if no cancellation
```

**When to change:**
- **Production:** Change to `7` (minimum GDPR requirement)
- Users accidental deletes → increase to 14
- Users frustrated by wait → decrease to 3

---

### `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS`

**What it does:** Minimum account age before deletion is allowed

**Current value:** `0` (can delete immediately, for testing)

**What it controls:**
- New accounts cannot delete until [X] days old
- Prevents abuse of sign-up/delete cycles

**Possible values:**
| Days | Restriction | Business Impact |
|------|-----------|-----------------|
| 0 | None (current) | Can delete immediately |
| 7 | Minimal | Prevents quick abuse |
| 30 | Moderate | Force 1-month commitment |
| 90 | Strong | Force 3-month commitment |

**Example:**
```
User signs up: Aug 5
Can delete after: Aug 35 (if set to 30 days)
Cannot delete before: Aug 34
```

**When to change:**
- **Production:** Change to `30` (standard e-commerce)
- Too many bot sign-ups → increase to 90
- Want low friction for users → keep at 0

---

## Delivery Partner Settings

### `KOOMBIYO_WAYBILL_POOL_MIN`

**What it does:** Minimum number of pre-generated waybills to keep in stock

**Current value:** `20` (maintain 20 waybills)

**What it controls:**
- How many "ready-to-use" waybills we have
- When stock falls below this, we refill automatically
- Prevents "out of waybills" errors

**Possible values:**
| Waybills | Order Capacity | Margin |
|----------|----------------|--------|
| 10 | ~10 orders | Tight (risky) |
| 20 | ~20 orders | Current - comfortable |
| 50 | ~50 orders | Generous (waste?) |

**Why we do this:**
- Waybills take time to generate
- Pre-generating them speeds up shipment
- If we hit zero → shipments delayed

**When to change:**
- Order volume increasing → increase to 50
- Too many unused waybills → decrease to 10
- Koombiyo API slow → increase to 30

---

### `KOOMBIYO_WAYBILL_POOL_REFILL_LIMIT`

**What it does:** How many waybills to create when refilling pool

**Current value:** `50` (refill to 50 when we drop below min)

**What it controls:**
- When `KOOMBIYO_WAYBILL_POOL_MIN` is hit, create this many
- Batch refill rather than refilling 1-by-1

**Example:**
```
Min pool: 20
Refill amount: 50
Current: 15 waybills → TRIGGER REFILL → Create 50 → Total: 65
```

**Possible values:**
| Count | Efficiency | Cost |
|-------|-----------|------|
| 25 | Conservative | Low |
| 50 | Current - balanced | Medium |
| 100 | Bulk (efficient) | Higher upfront |

**When to change:**
- High order volume → increase to 100 (bulk refill is cheaper)
- Low volume (testing) → decrease to 25
- Koombiyo charges per-request → increase to 100

---

### `KOOMBIYO_PICKUP_DEBOUNCE_MS`

**What it does:** How often to batch pickup requests (in milliseconds)

**Current value:** `900000` (15 minutes = 900,000 ms)

**What it controls:**
- How often we tell Koombiyo "come pick up orders"
- Batching saves on courier costs
- Longer = more batching = lower cost but slower pickups

**Possible values:**
| Milliseconds | Minutes | Use Case |
|-------------|---------|----------|
| 300000 | 5 | Frequent pickups (premium) |
| 600000 | 10 | Balanced |
| 900000 | 15 | Current - cost-effective |
| 1800000 | 30 | Slow (high volume batching) |

**Real example:**
```
1:00 PM: First order ready
1:05 PM: Batch 1 → Schedule pickup
1:10 PM: More orders ready (wait, not yet)
1:15 PM: Pickup arrives
1:15 PM: Batch 2 → Schedule next pickup for 1:30 PM
```

**When to change:**
- Customers complaining slow pickup → decrease to 5 min
- Want cost savings → increase to 30 min
- Peak season (many orders) → keep at 15

---

### `KOOMBIYO_SEND_PICKUP_REQUEST`

**What it does:** Whether to actually send pickup requests to Koombiyo

**Current value:** `true` (LIVE MODE - sends real requests)

**What it controls:**
- If `false`: System acts like it works, but doesn't contact Koombiyo
- If `true`: Actually sends pickup requests (REAL MODE)

**Possible values:**
| Value | Mode | Use |
|-------|------|-----|
| `false` | Test | Development, staging, testing |
| `true` | Live | Production only |

**⚠️ CRITICAL:**
- Production → `true` (actually request pickups)
- Testing → `false` (don't actually call Koombiyo)

**When to change:**
- Moving to production → change to `true`
- Testing new feature → set to `false`
- Maintenance window → temporarily `false`

---

### `KOOMBIYO_COLOMBO_DISTRICTS`

**What it does:** Comma-separated list of Koombiyo district IDs treated as "Colombo area" for pickup cutoff

**Current value:** `5` (Colombo district only)

**What it controls:**
- Which districts get the 3:00 PM cutoff vs 12:00 PM cutoff
- Only these districts are eligible for the later Colombo cutoff

**Example values:**
| Value | Districts Included |
|-------|-------------------|
| `5` | Colombo only (current) |
| `5,7,10` | Colombo + Gampaha + Kalutara (Colombo metro) |
| `5,7,10,11` | Colombo metro + Kandy |

**When to change:**
- Expanding coverage to include nearby districts → add their Koombiyo IDs
- Koombiyo changes their service areas → update the list

---

### `KOOMBIYO_PICKUP_CUTOFF_COLOMBO_HOUR`

**What it does:** Cutoff hour (24h format) for Colombo-area sellers

**Current value:** `15` (3:00 PM Colombo time)

**What it controls:**
- Sellers in `KOOMBIYO_COLOMBO_DISTRICTS` must click "Ready to Ship" before this hour
- After this hour, pickup is deferred to next business day 9:00 AM

---

### `KOOMBIYO_PICKUP_CUTOFF_OTHER_HOUR`

**What it does:** Cutoff hour (24h format) for non-Colombo sellers

**Current value:** `12` (12:00 PM Colombo time)

**What it controls:**
- Sellers outside `KOOMBIYO_COLOMBO_DISTRICTS` must click "Ready to Ship" before this hour
- After this hour, pickup is deferred to next business day 9:00 AM

---

### `KOOMBIYO_PICKUP_DEFER_HOUR`

**What it does:** Hour (24h format) for deferred pickup requests

**Current value:** `9` (9:00 AM Colombo time)

**What it controls:**
- When a seller misses the cutoff, their pickup is rescheduled to this hour on the next business day
- Always 9:00 AM in your configuration

---

## Summary Table

| Variable | Current | Purpose | Change When |
|----------|---------|---------|------------|
| **Authentication** | | | |
| JWT_EXPIRES_IN | 7d | User session duration | Security policy change |
| **OTP Settings** | | | |
| OTP_EXPIRES_IN_SECONDS | 300 | OTP validity (5 min) | SMS delay or fraud increase |
| OTP_RESEND_COOLDOWN | 60 | Resend wait (1 min) | Prevent spam or user complaints |
| **Email** | | | |
| MAIL_FROM | Portal Verification | Email sender name | Rebranding or email type change |
| **Wishlist** | | | |
| WISHLIST_MAX_ITEMS | 500 | Max favorites per user | Performance issues or user feedback |
| **Marketplace** | | | |
| DEFAULT_COUNTRY_CODE | LK | Marketplace country | Expanding to new market |
| **Seller & Orders** | | | |
| SELLER_ACCEPT_DAYS | 1 | Order acceptance deadline | Sellers need more time |
| SELLER_SHIP_DAYS | 3 | Shipping deadline | Fulfill faster/slower |
| DELIVERY_DAYS | 3 | Delivery estimate | Faster/slower courier |
| **Shipping Costs** | | | |
| SHIPPING_BASE_FEE | 500 | Base shipping cost | Negotiate new rates |
| SHIPPING_BASE_WEIGHT_KG | 1 | Included weight | Encourage bulk orders |
| SHIPPING_FEE_PER_KG | 125 | Per-kg cost | Courier rate change |
| **Payments** | | | |
| CARD_PAYMENT_FEE_RATE | 2.5% | Processing fee | Better processor deal |
| PAYOUT_HOLD_DAYS | 5 | Chargeback protection | Risk/seller balance |
| **Returns & Refunds** | | | |
| COD_MAX_VALUE | 4999 | Max COD order | Fraud prevention |
| DEFAULT_DELIVERY_LOCATION | Colombo Fort | Default city | HQ location change |
| **Account Management** | | | |
| REMINDER_COOLDOWN_DAYS | 0 | Deletion wait ⚠️ | Change to 7 for production |
| MIN_ACCOUNT_AGE_FOR_DELETE | 0 | Min account age ⚠️ | Change to 30 for production |
| **Koombiyo Delivery** | | | |
| KOOMBIYO_WAYBILL_POOL_MIN | 20 | Min waybill stock | Order volume change |
| KOOMBIYO_WAYBILL_POOL_REFILL | 50 | Refill amount | Cost optimization |
| KOOMBIYO_PICKUP_DEBOUNCE_MS | 900000 | Pickup batching (15min) | Speed vs cost |
| KOOMBIYO_SEND_PICKUP_REQUEST | false ⚠️ | Test vs live mode | Change to `true` for production |

---

## Quick Checklist: Before Production

```
AUTHENTICATION & SESSION:
- [ ] JWT_EXPIRES_IN - Confirm 7d or adjust per policy (1h = secure, 7d = user-friendly)

OTP & VERIFICATION:
- [ ] OTP_EXPIRES_IN_SECONDS - Confirm 300s (5 min) or adjust
- [ ] OTP_RESEND_COOLDOWN - Confirm 60s or adjust
- [ ] MAIL_FROM - Verify email domain is registered with email provider

WISHLIST:
- [ ] WISHLIST_MAX_ITEMS - Set to 500 or adjust based on storage/performance

SELLER & ORDERS:
- [ ] SELLER_ACCEPT_DAYS - Set to business requirement (1-3 days)
- [ ] SELLER_SHIP_DAYS - Set to fulfillment capability (2-5 days)
- [ ] DELIVERY_DAYS - Set to courier timeline (1-7 days)

SHIPPING COSTS:
- [ ] SHIPPING_BASE_FEE - Negotiate with courier
- [ ] SHIPPING_BASE_WEIGHT_KG - Set based on courier package
- [ ] SHIPPING_FEE_PER_KG - Match courier rates

PAYMENTS & COMMISSIONS:
- [ ] CARD_PAYMENT_FEE_RATE - Confirm with payment processor
- [ ] PAYOUT_HOLD_DAYS - Set risk policy (3-7 days)
- [ ] COD_MAX_VALUE - Set based on courier capacity
- [ ] DEFAULT_DELIVERY_LOCATION - Update to headquarters city

ACCOUNT MANAGEMENT:
- [ ] REMINDER_COOLDOWN_DAYS - Change from 0 to 7 (GDPR compliant)
- [ ] MIN_ACCOUNT_AGE_FOR_DELETE_DAYS - Change from 0 to 30 (prevent abuse)

MARKETPLACE:
- [ ] DEFAULT_COUNTRY_CODE - Confirm LK or update

DELIVERY PARTNER:
- [ ] KOOMBIYO_WAYBILL_POOL_MIN - Set to 20 or adjust
- [ ] KOOMBIYO_WAYBILL_POOL_REFILL - Set to 50 or adjust
- [ ] KOOMBIYO_PICKUP_DEBOUNCE_MS - Keep 900000 (15 min) or adjust
- [ ] KOOMBIYO_SEND_PICKUP_REQUEST - Change from false to TRUE ⚠️ CRITICAL
```

---

**Last reviewed:** August 5, 2026  
**Next review:** Quarterly or when business policy changes
