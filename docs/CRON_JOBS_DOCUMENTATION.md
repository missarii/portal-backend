# Cron Jobs Documentation

All scheduled background jobs in the Portal Nest codebase. Powered by `@nestjs/schedule` with `ScheduleModule.forRoot()` registered once in `AppModule`.

---

## Summary

| # | Job | Schedule | Frequency | File |
|---|-----|----------|-----------|------|
| 1 | Expire overdue orders | Every minute | `* * * * *` | `src/orders/cron/order-expiry.cron.ts` |
| 2 | Auto-activate seller holiday mode | Daily 2:00 AM | `0 2 * * *` | `src/partner-account/ecommerce/seller-details/store/services/seller-holiday-mode-scheduler.service.ts` |
| 3 | Auto-revert expired seller pending changes | Every 6 hours | `0 */6 * * *` | `src/admin/seller-account-changes/cron/seller-account-auto-revert.cron.ts` |
| 4 | Purge old guest product view sessions | Daily 3:00 AM | `0 3 * * *` | `src/marketplace/services/view-tracking.service.ts` |
| 5 | Purge stale cart validation logs | Daily 3:00 AM | `0 3 * * *` | `src/cart/services/cart-cleanup.service.ts` |

---

## 1. Expire Overdue Orders

**Class:** `OrderExpiryCron`
**File:** [src/orders/cron/order-expiry.cron.ts](src/orders/cron/order-expiry.cron.ts)
**Schedule:** Every minute (`CronExpression.EVERY_MINUTE`)

### What it does
Finds all orders with status `PENDING` whose `acceptDeadline` has passed (seller did not accept/reject within 24 hours) and expires them automatically.

### Per expired order (in a transaction):
1. Each order item's stock is restored (if not already restored)
2. Each item status →’ `CANCELLED` with `cancelledBy: SYSTEM`
3. Order status →’ `EXPIRED` with `cancelledBy: SYSTEM`
4. Tracking event `ORDER_EXPIRED` added

### Why every minute?
The `acceptDeadline` is set to exactly 24h from order placement. Running every minute ensures orders expire within 1 minute of their deadline rather than waiting up to hours.

### Error handling
Each order is wrapped in its own `$transaction`. If one fails it logs the error and continues to the next â€” a single bad order does not block the rest.

### Key fields involved
| Field | Model | Purpose |
|-------|-------|---------|
| `acceptDeadline` | `Order` | 24h window set at order placement |
| `status` | `Order` | `PENDING` →’ `EXPIRED` |
| `stockRestored` | `OrderItem` | Guard against double-restore |

---

## 2. Auto-Activate Seller Holiday Mode

**Class:** `SellerHolidayModeSchedulerService`
**File:** [src/partner-account/ecommerce/seller-details/store/services/seller-holiday-mode-scheduler.service.ts](src/partner-account/ecommerce/seller-details/store/services/seller-holiday-mode-scheduler.service.ts)
**Schedule:** Daily at 2:00 AM (`CronExpression.EVERY_DAY_AT_2AM`)

### What it does
Finds all active sellers who have not logged in for 180+ days and whose store is not already in holiday mode, then automatically enables holiday mode for them.

### Conditions to trigger
- `sellerAccount.lastLoginAt` â‰¤ (now âˆ’ 180 days) AND not null
- `sellerAccount.status = ACTIVE`
- `store.isHolidayMode = false`

### Actions per seller
```
store.isHolidayMode        →’ true
store.holidayModeStartDate →’ now
store.holidayModeEndDate   →’ null  (indefinite)
store.holidayModeAutoEnabled →’ true
```

### Error handling
Each seller update is individually try/caught. Failures are logged per seller and counted in the summary log.

### Manual trigger
The service also exposes `manualTrigger()` which can be called by an admin API endpoint for testing or emergency use.

---

## 3. Auto-Revert Expired Seller Pending Changes

**Class:** `SellerAccountAutoRevertCron`
**File:** [src/admin/seller-account-changes/cron/seller-account-auto-revert.cron.ts](src/admin/seller-account-changes/cron/seller-account-auto-revert.cron.ts)
**Schedule:** Every 6 hours (`'0 */6 * * *'`)

### What it does
When an admin rejects a seller's pending account change, the seller has 48 hours to resubmit. If they don't, this cron clears the rejected pending fields so the seller's profile stays clean.

### Change groups handled (7 types)

| Group | Model | Trigger field |
|-------|-------|---------------|
| Store name | `Store` | `pendingStoreNameReviewStatus = REJECTED` + `pendingStoreNameAutoRevertAt â‰¤ now` |
| Company info | `BusinessDetails` | `pendingCompanyInfoReviewStatus = REJECTED` + `pendingCompanyInfoAutoRevertAt â‰¤ now` |
| Person In Charge (PIC) | `BusinessDetails` | `pendingPicReviewStatus = REJECTED` + `pendingPicAutoRevertAt â‰¤ now` |
| Seller info | `BusinessDetails` | `pendingSellerInfoReviewStatus = REJECTED` + `pendingSellerInfoAutoRevertAt â‰¤ now` |
| Business type | `BusinessDetails` | `pendingBusinessTypeReviewStatus = REJECTED` + `pendingBusinessTypeAutoRevertAt â‰¤ now` |
| Bank details | `BankDetails` | `pendingBankDetailsReviewStatus = REJECTED` + `pendingBankDetailsAutoRevertAt â‰¤ now` |
| Address details | `SellerAddressDetails` | `pendingAddressReviewStatus = REJECTED` + `pendingAddressAutoRevertAt â‰¤ now` |

### Actions per group
All `pending*` fields for that group are nulled out atomically (single `update` call). For business type, `businessType` itself is also reverted to `LOCAL_SELLER`.

### Error handling
The entire job is wrapped in a single try/catch. If anything throws, the error is logged with stack trace. There is no per-item isolation â€” a DB error mid-run will stop the rest of that run.

---

## 4. Purge Old Guest Product View Sessions

**Class:** `ViewTrackingService`
**File:** [src/marketplace/services/view-tracking.service.ts](src/marketplace/services/view-tracking.service.ts)
**Schedule:** Daily at 3:00 AM (`'0 3 * * *'` â€” raw cron string)

### What it does
Deletes all `ProductViewSession` rows older than 30 days. These sessions track which products guest (unauthenticated) users have viewed, used for deduplicating view counts.

### Condition
`productViewSession.viewedAt < (now âˆ’ 30 days)`

### Action
```
prisma.productViewSession.deleteMany({ where: { viewedAt: { lt: cutoff } } })
```

### Why 30 days?
Guest sessions are only needed to prevent a single guest from inflating view counts on repeated visits within a short window. After 30 days the data has no analytical value and can be purged to keep the table lean.

### Error handling
No explicit try/catch â€” any error will propagate as an unhandled promise rejection and be logged by the NestJS global exception handler.

---

## 5. Purge Stale Cart Validation Logs

**Class:** `CartCleanupService`
**File:** [src/cart/services/cart-cleanup.service.ts](src/cart/services/cart-cleanup.service.ts)
**Schedule:** Daily at 3:00 AM (`CronExpression.EVERY_DAY_AT_3AM`)

### What it does
Deletes `CartValidationLog` rows that have exceeded the 7-day retention window. These logs record cart changes (holiday mode, stock, price, availability) shown to buyers in the "Product Availability" and "Order Changes" screens.

### Condition
Two cleanup rules run in parallel â€” both use the same 7-day cutoff:

1. **Validation logs** â€” deleted when `createdAt` is older than 7 days (read or unread)
2. **Hidden cart items** â€” deleted when `isHidden = true` AND `updatedAt` is older than 7 days (`updatedAt` is stamped by Prisma `@updatedAt` when `isHidden` is set, making it a reliable proxy for the hide date)

### Action
```typescript
Promise.all([
    prisma.cartValidationLog.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    prisma.cartItem.deleteMany({ where: { isHidden: true, updatedAt: { lt: cutoff } } }),
])
```

### Deletion behaviour
Single bulk `DELETE WHERE` â€” all matching rows are removed in **one database call**, not one by one. Fast and non-blocking for any realistic log volume.

### Why 7 days?
Change notifications and hidden cart items are only actionable for a short window. After a week the buyer has either acted or abandoned the session. Keeping soft-hidden items longer wastes storage and the condition (out of stock, holiday, unavailable) is unlikely to reverse after that long without the buyer noticing.

### Error handling
No per-row isolation needed â€” the `deleteMany` is atomic. Any DB error propagates as an unhandled rejection and is logged by the NestJS global exception handler.

---

## Adding a New Cron Job

1. Create a provider class decorated with `@Injectable()`
2. Add the `@Cron(...)` decorator to the method â€” use a `CronExpression` constant or a raw cron string
3. Register the class as a `provider` in its feature module
4. No need to touch `AppModule` â€” `ScheduleModule.forRoot()` is already registered globally

```typescript
import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class MyNewCron {
    @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
    async run() {
        // ...
    }
}
```

## Environment Notes

- All times are **server time** (UTC on most servers â€” confirm with deployment timezone config)
- `ScheduleModule.forRoot()` is in [src/app.module.ts](src/app.module.ts) â€” do not add it again in feature modules
- Cron jobs run in the same Node.js process as the API server

