# Product Return Policy & Delivery — Buyer Product View

Base URL: `http://localhost:3000`
Endpoint: **GET** `/marketplace/products/:id` (existing buyer product detail)
Auth: optional (buyer JWT). Works for guests too.

This feature adds two blocks to the buyer product-detail response: **`returnPolicy`** (return tag + conditions, driven by the product's L3 category) and **`delivery`** (fee, estimate, COD, deliver-to address).

---

## 1. Concept — one code drives everything

Every L3 category stores a single **`returnConditionCode` (C1–C8)**. The product-page **Tag (A/B)**, titles, condition text, and valid return reasons are all **derived from that code** via a backend config (`src/marketplace/config/return-conditions.ts`) — no repeated text in the DB.

**Tag derivation:** code ∈ **{C6, C7, C8}** → **Tag A** ("This Item Cannot Be Returned"); codes **C1–C5** → **Tag B** ("14 Days Return Window").

### Condition codes
| Code | Applies to | Tag | Returnable |
|---|---|---|---|
| C1 | Standard products | B | Yes — unused, original packaging |
| C2 | Fashion clothing | B | Yes — unworn, tags attached |
| C3 | Sealed health/beauty/hygiene, bedding, oils | B | Yes — seal intact |
| C4 | Electronics, accessories, toys, appliances | B | Yes — defective/wrong/incomplete only |
| C5 | Furniture, large appliances | B | Yes — damaged-at-delivery only |
| C6 | Food, perishables, baby food | A | No (Customer Care for expired) |
| C7 | Digital goods, gift cards | A | No — no exceptions |
| C8 | Underwear, swimwear, socks, contact lenses | A | No (wrong-item exception only) |

The **Return Item button in order history stays visible for all categories** (Portal policy) — this feature only controls the **product-page tag** and, later, which return reasons the form offers. Return-form filtering is **not built yet** but plugs into the same `conditionCode`.

---

## 2. Response additions

### `returnPolicy`
```json
"returnPolicy": {
  "conditionCode": "C4",
  "returnable": true,
  "tag": {
    "type": "B",
    "title": "14 Days Return Window",
    "description": "Change of mind is not an accepted reason for returns. Please check the product details carefully before making your purchase."
  },
  "conditionText": "Returnable if it is defective, damaged, wrong, or incomplete. A product that has been opened or used and works fine cannot be returned. For mobile phones, inserting a SIM or connecting to Wi-Fi counts as use...",
  "returnWindowDays": 14,
  "validReturnReasons": [
    "Wrong Item Received", "Damaged or Defective Product", "Product Does Not Match Its Listing",
    "Incomplete Product or Missing Parts", "Expired Products", "Empty Package Received",
    "One or More Items Missing from Your Order", "Counterfeit or Fake Products",
    "Order Not Received but Marked as Delivered", "Sizing Issues with Fashion Products"
  ],
  "exceptionNote": null
}
```

Tag A example (`C7` digital):
```json
"returnPolicy": {
  "conditionCode": "C7",
  "returnable": false,
  "tag": { "type": "A", "title": "This Item Cannot Be Returned", "description": "Due to the nature of this product..." },
  "conditionText": "Non-returnable with no exceptions. Once the product is delivered, downloaded, accessed, or the code is revealed, the transaction is final.",
  "returnWindowDays": 14,
  "validReturnReasons": [],
  "exceptionNote": "Digital goods and gift cards cannot be returned once delivered."
}
```

| Field | Notes |
|---|---|
| `conditionCode` | C1–C8 from the product's L3 category (falls back to `C1` if unset) |
| `returnable` | `true` = Tag B; `false` = Tag A |
| `tag.type` | `A` or `B` — drives the product-page tag |
| `conditionText` | The condition-code definition text |
| `returnWindowDays` | Fixed **14** |
| `validReturnReasons` | Tag B → full list (+ fashion sizing); Tag A → exception reasons only; C7 → empty |
| `exceptionNote` | Extra note for non-returnable categories; `null` for returnable |

### `delivery`
```json
"delivery": {
  "deliverTo": {
    "id": "cmo8ppp6m0001w11wf9lhjsw4",
    "userId": "cmj85vgip000gw1i0ph9m0okb",
    "type": "WORK",
    "isDefault": true,
    "contactName": "Nimal Silva",
    "contactNumber": "0712345678",
    "addressLine1": "Level 5, World Trade Center",
    "addressLine2": null,
    "countryId": "cmizwmzgd0000w1007bnywncg",
    "provinceId": "cmizwmzgs0002w100taxuyr9p",
    "districtId": "cmizwmzhr000mw100omvpti1g",
    "cityId": "cmizwmzk60036w1009l2dsmm9",
    "createdAt": "2026-04-21T14:21:45.023Z",
    "updatedAt": "2026-05-12T13:40:21.510Z",
    "country": { "id": "cmizwmzgd0000w1007bnywncg", "name": "Sri Lanka", "code": "LK", "phoneCode": "+94", "flagEmoji": "🇱🇰" },
    "province": { "id": "cmizwmzgs0002w100taxuyr9p", "name": "Western", "code": "WP" },
    "district": { "id": "cmizwmzhr000mw100omvpti1g", "name": "Colombo", "code": "CMB" },
    "city": { "id": "cmizwmzk60036w1009l2dsmm9", "name": "Avissawella" }
  },
  "defaultLocation": "Colombo Fort",
  "deliveryFee": 350,
  "estimatedDelivery": { "earliest": "2026-08-30", "latest": "2026-09-03" },
  "codAvailable": true,
  "isImported": true,
  "importCountry": "United Arab Emirates"
}
```

**Address behaviour (matches the screenshots):**
- **Logged-in buyer with a default address** → `deliverTo` is populated from their default `UserAddress`.
- **Guest / logged-in without an address** → `deliverTo` is `null`; the frontend shows `defaultLocation` with a "Change" affordance.

| Field | Notes |
|---|---|
| `deliverTo` | Buyer's **full default address** (all fields + country/province/district/city, same as the address-list response), or `null` |
| `defaultLocation` | Fallback label (env `DEFAULT_DELIVERY_LOCATION`, default "Colombo Fort") |
| `deliveryFee` | Weight-based, same formula as checkout (`SHIPPING_BASE_FEE` + per-kg) |
| `estimatedDelivery` | `{ earliest, latest }` business-day range (same calc as cart) |
| `codAvailable` | `true` when the price a buyer could pay ≤ `COD_MAX_VALUE`. Variable products use the **highest** enabled-variant price (effective offer price when on offer) so `true` = COD holds for all variants; single = effective price; wholesale = unit price |
| `isImported` / `importCountry` | From the product |

> Delivery fee uses the product's package weight for SINGLE / WHOLESALE_SINGLE; VARIABLE / WHOLESALE_VARIABLE use the base weight (per-variant weight isn't loaded on the detail view) — it's a pre-purchase estimate; the exact fee is finalised at checkout.

---

## 3. Data model
```prisma
enum ReturnConditionCode { C1 C2 C3 C4 C5 C6 C7 C8 }

model Category {
  ...
  returnConditionCode ReturnConditionCode?  // L3 categories only
}
```

## 4. Seeder
```bash
npx ts-node prisma/seeds/seed-return-conditions.ts
```
Assigns a code to every active L3 category via L2 defaults + L3 overrides (matching the policy doc). Idempotent. Self-verifies: prints the code distribution and the full **Tag A** list so it can be checked against the doc's quick-reference (currently **64 Tag A** categories: 48 × C6, 6 × C7, 10 × C8).

## 5. Environment variables
| Variable | Default | Purpose |
|---|---|---|
| `COD_MAX_VALUE` | `100000` | Max product price for COD to be offered |
| `DEFAULT_DELIVERY_LOCATION` | `Colombo Fort` | Fallback "Deliver To" for guests |

Delivery fee/estimate reuse the existing checkout vars: `SHIPPING_BASE_FEE`, `SHIPPING_FEE_PER_KG`, `SHIPPING_BASE_WEIGHT_KG`, `SELLER_ACCEPT_DAYS`, `SELLER_SHIP_DAYS`, `DELIVERY_DAYS`.

## 6. Files
| File | Role |
|---|---|
| `prisma/schema.prisma` | `ReturnConditionCode` enum + `Category.returnConditionCode` |
| `src/marketplace/config/return-conditions.ts` | Code → tag/text/reasons config |
| `prisma/seeds/seed-return-conditions.ts` | Category → code seeder |
| `src/marketplace/services/delivery-calc.service.ts` | Delivery fee/estimate/COD helper |
| `src/marketplace/services/marketplace.service.ts` | Builds `returnPolicy` + `delivery` in `getProductDetail` |
| `src/marketplace/dto/product-detail.dto.ts` | `ReturnPolicyDto`, `DeliveryInfoDto` |

## 7. Not built yet (designed to plug in)
- **Return form reason filtering** in order history — will read the same `conditionCode` to show the right reasons (Tag B: full list; Tag A: exceptions).
- The delivery block is **inline only** (per decision) — no separate "Change address" recompute endpoint.
