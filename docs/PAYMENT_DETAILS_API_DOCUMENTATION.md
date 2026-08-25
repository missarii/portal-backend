# Payment Details API Documentation

Base URL: `http://localhost:3000`
Seller Auth: Bearer JWT (from `POST /partners/ecommerce/auth/login`)
Admin Auth: Bearer JWT (from `POST /admin/auth/login`)

---

## Overview

The Payment Details section covers four screens in the seller portal:

| Screen | Status | Prefix |
|---|---|---|
| Commission Rates | **Implemented** | `/partners/ecommerce/payments/commission-rates` |
| Commission Calculator | **Implemented** | `/partners/ecommerce/payments/commission-calculator` |
| Payout Details | **Implemented** — see [CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md](CP_LOGIN_AND_PAYOUT_API_DOCUMENTATION.md) | `/partners/ecommerce/payments/payouts` |
| Payment Summary | **Implemented** | `/partners/ecommerce/payments/summary` |

---

## Table of Contents

**Seller Endpoints**
1. [Get Commission Rates Tree](#1-get-commission-rates-tree)
2. [Commission Calculator](#2-commission-calculator)

**Admin Endpoints**
3. [Set / Update Commission Rate](#3-set--update-commission-rate)
4. [Get Rate Change History](#4-get-rate-change-history)

---

## Data Model

### CommissionRate
One record per L3 category. Always holds the **current live rate**.

| Field | Type | Notes |
|---|---|---|
| `id` | string | cuid |
| `categoryId` | string | unique — L3 categories only |
| `rate` | Decimal(5,2) | e.g. `2.50` = 2.5% |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | Updated every time the rate changes |

### CommissionRateHistory
Full audit trail. Every rate change closes the previous row and opens a new one.

| Field | Type | Notes |
|---|---|---|
| `id` | string | cuid |
| `commissionRateId` | string | FK → CommissionRate |
| `rate` | Decimal(5,2) | Rate that was active during this period |
| `effectiveFrom` | DateTime | When this rate became active |
| `effectiveTo` | DateTime? | `null` = currently active rate |
| `changedByAdminId` | string? | `null` for seeder/system rates |
| `createdAt` | DateTime | |

---

## Business Rules

- Commission rates are set **strictly on L3 (leaf) categories** only — the service rejects L1/L2.
- Each L3 category has **exactly one** current rate.
- L1 and L2 nodes in the seller response show a **computed `rateRange`** (`min`/`max`) derived from their L3 descendants.
- Rate changes are **non-destructive** — the old rate is closed in history (`effectiveTo = now`) and a new entry is opened (`effectiveFrom = now, effectiveTo = null`).
- All active L3 categories are seeded with rates from the pool `[2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0, 8.0, 10.0]`.
- **Card payment fee** is a flat platform fee configured via `CARD_PAYMENT_FEE_RATE` env variable (default `2.5%`). Applied on top of the commission rate — only for card transactions.

---

## Seller Endpoints

### 1. Get Commission Rates Tree

Returns the full L1 → L2 → L3 category tree with commission rates.
Optionally filtered by a search term matching at any level.

**GET** `/partners/ecommerce/payments/commission-rates`

**Headers:** `Authorization: Bearer <seller-token>`

**Query Params:**

| Param | Type | Required | Notes |
|---|---|---|---|
| `search` | string | No | Case-insensitive substring match against category name at any level (max 100 chars) |

**Search behaviour:**

| Match at level | What is returned |
|---|---|
| L1 | Full L1 subtree (all L2s and L3s) |
| L2 | That L2 + all its L3 children + its L1 parent as wrapper |
| L3 | That L3 + its L2 parent + L1 grandparent as wrappers |
| No match | Empty array `[]` |

**Response 200:**

```json
[
  {
    "id": "clcat1",
    "name": "Electronic Devices",
    "level": 1,
    "iconUrl": "https://example.com/icons/electronics.png",
    "rateRange": { "min": 2.5, "max": 10 },
    "children": [
      {
        "id": "clcat2",
        "name": "Mobiles & Tablets",
        "level": 2,
        "rateRange": { "min": 4.5, "max": 10 },
        "children": [
          {
            "id": "clcat3",
            "name": "Smart Phones",
            "level": 3,
            "rate": 10
          },
          {
            "id": "clcat4",
            "name": "Feature Phones",
            "level": 3,
            "rate": 7
          },
          {
            "id": "clcat5",
            "name": "Tablets",
            "level": 3,
            "rate": 4.5
          }
        ]
      },
      {
        "id": "clcat6",
        "name": "Laptops",
        "level": 2,
        "rateRange": { "min": 6.5, "max": 10 },
        "children": [
          {
            "id": "clcat7",
            "name": "Gaming Laptops",
            "level": 3,
            "rate": 10
          },
          {
            "id": "clcat8",
            "name": "MacBook",
            "level": 3,
            "rate": 7
          }
        ]
      }
    ]
  },
  {
    "id": "clcat9",
    "name": "Fashion",
    "level": 1,
    "iconUrl": null,
    "rateRange": { "min": 2.5, "max": 10 },
    "children": [ "..." ]
  }
]
```

**Search example — `?search=phone`:**

```json
[
  {
    "id": "clcat1",
    "name": "Electronic Devices",
    "level": 1,
    "iconUrl": "https://example.com/icons/electronics.png",
    "rateRange": { "min": 7, "max": 10 },
    "children": [
      {
        "id": "clcat2",
        "name": "Mobiles & Tablets",
        "level": 2,
        "rateRange": { "min": 7, "max": 10 },
        "children": [
          {
            "id": "clcat3",
            "name": "Smart Phones",
            "level": 3,
            "rate": 10
          },
          {
            "id": "clcat4",
            "name": "Feature Phones",
            "level": 3,
            "rate": 7
          }
        ]
      }
    ]
  }
]
```

**`rateRange` notes:**
- On L1: `min`/`max` across **all L3 descendants** currently visible (after search filter).
- On L2: `min`/`max` across **its direct L3 children** currently visible.
- If a category has no L3 children with a rate, `rateRange` is `null`.
- If all L3 children under an L1/L2 have the same rate, `min === max`.

---

### 2. Commission Calculator

Calculates the seller's net earnings for a given selling price, L3 category, and payment method.
Commission rate is looked up from the category. Card payment fee is applied only when `paymentMethod = CARD`.

**POST** `/partners/ecommerce/payments/commission-calculator`

**Headers:** `Authorization: Bearer <seller-token>`

**Request Body:**

```json
{
  "categoryId": "clcat3",
  "price": 255000,
  "paymentMethod": "CARD"
}
```

| Field | Type | Validation |
|---|---|---|
| `categoryId` | string | Required. Must be an active L3 category with a commission rate configured. |
| `price` | number | Required. Positive. Max 2 decimal places. Max `100,000,000`. Final selling price after any discount. |
| `paymentMethod` | `"COD"` \| `"CARD"` | Required. |

**Response 200 — CARD:**

```json
{
  "input": {
    "categoryId": "clcat3",
    "categoryBreadcrumb": "Electronic Devices > Mobiles & Tablets > Smart Phones",
    "price": 255000,
    "paymentMethod": "CARD"
  },
  "commissionRate": 12.5,
  "cardFeeRate": 2.5,
  "breakdown": [
    { "label": "Selling Price",                      "amount": 255000, "type": "CREDIT" },
    { "label": "Commission (12.5%)",                 "amount":  31875, "type": "DEBIT"  },
    { "label": "Local Card Payment Fee (2.5%)",      "amount":   6375, "type": "DEBIT"  }
  ],
  "totalDeductions": 38250,
  "netEarnings": 216750,
  "percentageEarned": 85
}
```

**Response 200 — COD:**

```json
{
  "input": {
    "categoryId": "clcat3",
    "categoryBreadcrumb": "Electronic Devices > Mobiles & Tablets > Smart Phones",
    "price": 255000,
    "paymentMethod": "COD"
  },
  "commissionRate": 12.5,
  "breakdown": [
    { "label": "Selling Price",       "amount": 255000, "type": "CREDIT" },
    { "label": "Commission (12.5%)",  "amount":  31875, "type": "DEBIT"  }
  ],
  "totalDeductions": 31875,
  "netEarnings": 223125,
  "percentageEarned": 87.5
}
```

**Response field notes:**

| Field | Notes |
|---|---|
| `input` | Echo of the request with the resolved `categoryBreadcrumb` |
| `commissionRate` | Percentage from the category's `CommissionRate` record |
| `cardFeeRate` | Only present when `paymentMethod = CARD`. Sourced from `CARD_PAYMENT_FEE_RATE` env var |
| `breakdown` | Ordered array matching the UI display. Card fee line only included when `paymentMethod = CARD` |
| `totalDeductions` | Sum of all deduction amounts |
| `netEarnings` | `price − totalDeductions` |
| `percentageEarned` | `(netEarnings / price) × 100` — shown as "That's X% of the selling price" in UI |

All monetary values are rounded to **2 decimal places**.

**Error responses:**

| Status | Reason |
|---|---|
| `404 Not Found` | `categoryId` does not exist or is inactive |
| `422 Unprocessable Entity` | Category is not L3 |
| `422 Unprocessable Entity` | Category has no commission rate configured |
| `400 Bad Request` | Request body validation failure |
| `401 Unauthorized` | Missing or invalid token |

**Environment variable:**

| Variable | Default | Notes |
|---|---|---|
| `CARD_PAYMENT_FEE_RATE` | — | Required. Decimal percentage e.g. `2.5`. See [ENVIRONMENT_VARIABLES_GUIDE.md](ENVIRONMENT_VARIABLES_GUIDE.md) |

---

## Admin Endpoints

> Admin routes require: `Authorization: Bearer <admin-token>`
> Role restrictions are noted per endpoint.

### 3. Set / Update Commission Rate

Sets or updates the commission rate for a single L3 category.
If the category already has a rate, the current history entry is closed and a new one is opened.
If the new rate is identical to the existing rate, no change is made (idempotent).

**PATCH** `/admin/commission-rates/:categoryId`

**Roles:** `SUPER_ADMIN`, `ADMIN`

**Path Params:**

| Param | Notes |
|---|---|
| `categoryId` | ID of the **L3** category to set the rate on |

**Request Body:**

```json
{
  "rate": 5.5
}
```

| Field | Type | Validation |
|---|---|---|
| `rate` | number | Required. Min: `0.01`. Max: `100`. Max 2 decimal places. |

**Response 200:**

```json
{
  "categoryId": "clcat3",
  "categoryName": "Smart Phones",
  "rate": 5.5,
  "updatedAt": "2026-06-23T10:30:00.000Z"
}
```

**Error responses:**

| Status | Reason |
|---|---|
| `400 Bad Request` | `rate` fails validation |
| `400 Bad Request` | Category is not level 3 (L1/L2 passed) |
| `404 Not Found` | `categoryId` does not exist |
| `401 Unauthorized` | Missing or invalid token |
| `403 Forbidden` | Role is `MODERATOR` or `VIEWER` |

**Example error (L1/L2 category):**
```json
{
  "statusCode": 400,
  "message": "Commission rates can only be set on L3 (leaf) categories"
}
```

---

### 4. Get Rate Change History

Returns the full chronological audit trail of rate changes for a single L3 category.

**GET** `/admin/commission-rates/:categoryId/history`

**Roles:** `SUPER_ADMIN`, `ADMIN`, `MODERATOR`, `VIEWER`

**Path Params:**

| Param | Notes |
|---|---|
| `categoryId` | ID of the L3 category |

**Response 200:**

```json
{
  "categoryId": "clcat3",
  "categoryName": "Smart Phones",
  "currentRate": 5.5,
  "history": [
    {
      "rate": 5.5,
      "effectiveFrom": "2026-06-23T10:30:00.000Z",
      "effectiveTo": null,
      "changedByAdminId": "clzadmin1",
      "createdAt": "2026-06-23T10:30:00.000Z"
    },
    {
      "rate": 10,
      "effectiveFrom": "2026-06-01T00:00:00.000Z",
      "effectiveTo": "2026-06-23T10:30:00.000Z",
      "changedByAdminId": null,
      "createdAt": "2026-06-01T00:00:00.000Z"
    }
  ]
}
```

**History entry fields:**

| Field | Notes |
|---|---|
| `rate` | The rate that was active during this period |
| `effectiveFrom` | When this rate became active |
| `effectiveTo` | When this rate was superseded. `null` = currently active |
| `changedByAdminId` | Admin who made the change. `null` for seeder/system rates |
| `createdAt` | When the history record was written |

History is ordered **newest first** (most recent change at index 0).

**Error responses:**

| Status | Reason |
|---|---|
| `404 Not Found` | No commission rate record exists for `categoryId` |
| `401 Unauthorized` | Missing or invalid token |

---

## Seeder

`prisma/seeds/seed-commission-rates.ts`

All active L3 categories are hardcoded by slug with manually assigned rates. Re-running is safe and idempotent — only updates categories where the rate has changed, skips unchanged ones, and always preserves rate history.

```bash
npx ts-node prisma/seeds/seed-commission-rates.ts
```

Output legend:
- `[CREATED]` — first-time rate set for this category
- `[UPDATED]` — rate changed (old history entry closed, new one opened)
- Silent — rate unchanged, skipped
- `⚠` — slug not found in DB (typo or category was removed)

---

## Payment Summary

### 3. Payment Summary screen

**GET** `/partners/ecommerce/payments/summary`

**Headers:** `Authorization: Bearer <seller-token>`

| Query | Type | Required | Notes |
|---|---|---|---|
| `period` | string | No | `last7days` / `thisMonth` (default) / `last30days` / `last90days` / `lastYear` / `lifetime` / `custom` |
| `from` | `YYYY-MM-DD` | Conditional | Required when `period=custom` |
| `to` | `YYYY-MM-DD` | Conditional | Required when `period=custom` |

**Response 200 — empty state** (seller has no payouts at all):
```json
{ "hasData": false }
```

**Response 200 — normal:**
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

**Field notes:**

| Field | Notes |
|---|---|
| `balance.total.amount` | Sum of `netAmount` across all non-PAID payouts (`PENDING + SCHEDULED + PROCESSING + ON_HOLD`). Can be negative. |
| `balance.breakdown` | All 4 non-PAID statuses broken out individually. |
| `nextPayoutDate` | Payouts process every **Thursday**. If today is Thursday, returns next week's Thursday — never today. ISO date `YYYY-MM-DD`. |
| `performance.totalSales` | Sum of `grossAmount` (order item subtotals before deductions) for payouts in the period. |
| `performance.totalDeductions` | Sum of commissions + card fee + seller discounts combined. |
| `performance.totalRefunds` | Sum of `totalReturns` for payouts in the period. |
| `performance.netRevenue` | Sum of `netAmount` (seller's take-home) for payouts in the period. |

> Trend / graph comparison data (vs previous period) is **not yet included** in the response — to be added later.

**Error responses:**

| Status | Reason |
|---|---|
| `400 Bad Request` | `period=custom` without `from` and `to` |
| `400 Bad Request` | Invalid `period` value |
| `401 Unauthorized` | Missing or invalid token |
