# Cart Validation — QA Testing Guide (UI)

**Audience:** QA Testers
**Type:** UI / Functional Testing
**Feature:** Cart Validation System — Product Availability & Order Changes
**Last Updated:** 2026-07-14

---

## Overview

When a seller or admin changes a product's state (price, stock, availability, holiday mode), the buyer's cart automatically reflects those changes the next time they open the cart. Two notification screens appear:

| Screen | What it shows |
| --- | --- |
| **Product Availability** | Items removed because they are unavailable, out of stock, on holiday, or variant disabled |
| **Order Changes** | Items still in cart but price changed, quantity reduced, or below minimum order quantity |

---

## Accounts Required

| Role | Purpose |
| --- | --- |
| Buyer account | Main test subject — has items in cart |
| Seller account | Triggers price, stock, availability, and holiday changes |
| Admin account | Triggers product rejection and violation |

> Ensure the seller has at least 2–3 approved products with stock, and the buyer has all of them added to cart before starting each test.

---

## Pre-Test Reset Checklist

- [ ] Buyer cart is clean (clear all items)
- [ ] Seller products are Approved, availability ON, stock >= 5
- [ ] Seller store is not in holiday mode
- [ ] No pending change notifications on buyer's cart

---

## Test Scenarios

---

### Scenario 1 — Seller Activates Holiday Mode

**What this tests:** When a seller goes on holiday, all their products disappear from the buyer's cart and a notification appears.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Account > Store Settings > Holiday Mode
- [ ] Set a start date (today) and activate holiday mode
- [ ] Log out

#### Buyer — Expected UI

- [ ] Log in as Buyer and open the Cart
- [ ] A banner appears: "Some products are unavailable due to seller holiday mode and have been removed"
- [ ] Tapping the banner opens the Product Availability screen
- [ ] Each removed product shows: "This product is unavailable because the seller is currently on holiday mode and has been removed from your order"
- [ ] Those products are no longer visible in the cart items list
- [ ] Cart total and item count updated correctly
- [ ] Dismiss the Product Availability screen
- [ ] Banner disappears
- [ ] Order Changes banner does NOT appear

#### Recovery Test — Seller Deactivates Holiday Mode

- [ ] Seller deactivates holiday mode (Account > Store Settings > Holiday Mode > Deactivate)
- [ ] Buyer reopens cart
- [ ] Previously removed items reappear in the cart automatically
- [ ] No notification banner shown

---

### Scenario 2 — Seller Turns Off Product Availability

**What this tests:** When a seller manually disables a product, it is removed from all buyer carts.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product Name] > Toggle Availability OFF
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products are unavailable and have been removed from your order"
- [ ] Product Availability screen shows: "This product is no longer available and has been removed from your order"
- [ ] Product not visible in cart

#### Recovery Test

- [ ] Seller toggles product availability back ON
- [ ] Buyer reopens cart
- [ ] Product reappears in cart with original quantity

---

### Scenario 3 — Product Goes Out of Stock

**What this tests:** When a product's stock reaches 0, it is removed from the cart.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product Name] > Edit Stock > Set stock to 0
- [ ] Save changes
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products are out of stock and have been removed from your order"
- [ ] Product Availability screen shows: "This product is out of stock and has been removed from your order"
- [ ] Product not visible in cart

#### Recovery Test

- [ ] Seller restores stock (set stock to 5 or more)
- [ ] Buyer reopens cart
- [ ] Product reappears in cart

---

### Scenario 4 — Stock Reduced Below Cart Quantity

**What this tests:** When available stock is less than what the buyer has in their cart, the quantity is automatically reduced.

**Setup:** Buyer has Product A in cart with quantity 8. Seller then reduces stock to 3.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product A] > Edit Stock > Set stock to 3
- [ ] Save
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Product quantities have been updated due to availability changes"
- [ ] Tapping banner opens Order Changes screen
- [ ] Product A shows: "Quantity updated from 8 to 3 due to limited availability"
- [ ] In the cart, Product A quantity is now 3 (not 8)
- [ ] Cart total recalculated correctly
- [ ] Dismiss the Order Changes screen
- [ ] Banner disappears
- [ ] Product Availability banner does NOT appear

---

### Scenario 5 — Price Increase

**What this tests:** When a seller raises a product's price, the buyer sees a notification before placing an order.

**Setup:** Note the current price of Product B (e.g., Rs. 950,000). Buyer has it in cart.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product B] > Edit Price > Change price to Rs. 990,000
- [ ] Save
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some product prices have increased. Your order has been updated"
- [ ] Order Changes screen shows: "Price increased from Rs. 950,000 to Rs. 990,000"
- [ ] New price (Rs. 990,000) is shown in the cart
- [ ] Cart total reflects the new price

---

### Scenario 6 — Price Decrease

**What this tests:** When a seller lowers a price, the buyer is notified.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product B] > Edit Price > Change price to Rs. 850,000
- [ ] Save
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some product prices have decreased. Your order has been updated"
- [ ] Order Changes screen shows: "Price decreased from Rs. 950,000 to Rs. 850,000"
- [ ] New price (Rs. 850,000) shown in cart
- [ ] Cart total reflects lower price

---

### Scenario 7 — Offer / Discount Expires

**What this tests:** When a product's limited-time offer expires, the price reverts to the original and is treated as a price increase.

**Setup:** Add a product with an active offer (e.g., offer price Rs. 500,000, original Rs. 800,000) to buyer cart. Wait for the offer to expire or ask a developer to set the offer end date to a past date.

#### Buyer — Expected UI

- [ ] Open Cart after offer expires
- [ ] Banner: "Some product prices have increased. Your order has been updated"
- [ ] Order Changes screen shows old offer price vs new full price
- [ ] Cart now shows full price (Rs. 800,000)

---

### Scenario 8 — Minimum Order Quantity (MOQ) Changed

**What this tests:** Wholesale products only. If the seller changes the MOQ and the buyer's cart quantity is now below it.

**Setup:** Buyer has a Wholesale product in cart with quantity 3. Seller changes MOQ from 3 to 10.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Wholesale Product] > Edit Price Tiers > Change minimum quantity to 10
- [ ] Save
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products no longer meet the minimum order quantity"
- [ ] Order Changes screen shows: "Minimum order quantity changed from 3 to 10. Please update the quantity to continue"
- [ ] Product still visible in cart (not removed)
- [ ] Buyer must manually update quantity to 10 or more before placing order

---

### Scenario 9 — Admin Rejects a Product

**What this tests:** When an admin rejects a product during review, it disappears from buyer carts.

#### Admin Steps

- [ ] Log in as Admin
- [ ] Go to Product Management > [Product Name] > Review > Reject
- [ ] Submit rejection
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products are unavailable and have been removed from your order"
- [ ] Product Availability screen shows product as unavailable/removed
- [ ] Product not visible in cart

#### Recovery Test

- [ ] Admin approves the product later
- [ ] Buyer reopens cart
- [ ] Product reappears in cart

---

### Scenario 10 — Admin Marks Product as Violation

**What this tests:** Policy violation permanently removes the product from all carts with no recovery.

#### Admin Steps

- [ ] Log in as Admin
- [ ] Go to Product Management > [Product Name] > Mark as Violation
- [ ] Confirm
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products are unavailable and have been removed from your order"
- [ ] Product removed from cart
- [ ] Product does NOT reappear even after any admin action (permanent removal)

---

### Scenario 11 — Seller Edits a Published Product (Sent for Re-Review)

**What this tests:** When a seller edits any field of a published (Approved) product, the product instantly goes back to Pending status and disappears from buyer carts until admin re-approves it.

> Applies to all 4 product types: Single, Variable, Wholesale Single, Wholesale Variable.

#### Seller Steps

- [ ] Log in as Seller
- [ ] Go to Products > [Product Name] > Edit (any field — title, description, price, images)
- [ ] Make any change and click Submit for Review
- [ ] Confirm the product status changes to Pending in the seller dashboard
- [ ] Log out

#### Buyer — Expected UI

- [ ] Open Cart
- [ ] Banner: "Some products are unavailable and have been removed from your order"
- [ ] Product Availability screen shows product as unavailable/removed
- [ ] Product not visible in cart items

#### Recovery Test — Admin Approves Re-Submitted Product

- [ ] Admin logs in > Product Management > [Product Name] > Review > Approve
- [ ] Buyer reopens cart
- [ ] Product reappears in cart automatically

---

## Place Order — Validation Tests

These tests verify that the cart is re-validated when the buyer attempts to place an order.

---

### Order Test 1 — Place Order with Changed Price

#### Steps

- [ ] Buyer has Product B in cart
- [ ] Seller increases price (Scenario 5) — buyer does NOT open cart yet
- [ ] Buyer goes directly to Checkout > Place Order
- [ ] Order is NOT placed
- [ ] Screen shows: "Your order has been updated. Please review before continuing"
- [ ] Price change is shown with old and new price
- [ ] Buyer reviews and taps Place Order again
- [ ] Order is placed successfully

---

### Order Test 2 — Place Order with Out-of-Stock Item

#### Steps

- [ ] Buyer has Product A (qty 5) in cart
- [ ] Seller sets stock to 0 — buyer does NOT open cart
- [ ] Buyer goes to Checkout > Place Order
- [ ] Order is NOT placed
- [ ] Notification: "Some products are out of stock and have been removed from your order"
- [ ] Product A removed from selected items
- [ ] Buyer places order again (without Product A)
- [ ] Order placed for remaining items

---

### Order Test 3 — Place Order with Multiple Changes at Once

#### Steps

- [ ] Buyer has 3 products in cart:
  - Product A — seller sets stock to 0 (out of stock)
  - Product B — seller increases price
  - Product C — unchanged
- [ ] Buyer goes to Checkout > Place Order
- [ ] Order NOT placed
- [ ] Banner: "Your order has been updated. Please review before continuing"
- [ ] Product Availability section shows Product A removed
- [ ] Order Changes section shows Product B price increase
- [ ] Product C unaffected
- [ ] Buyer dismisses both sections and places order again
- [ ] Order placed for Product C only (or B + C if buyer accepts the new price)

---

## Notification Banner Behaviour Tests

---

### Banner Test 1 — Both Screens Have Changes

- [ ] Set up both an availability change (Scenario 2) AND a price change (Scenario 5) for different products in the same cart
- [ ] Buyer opens cart
- [ ] Both banners / tabs visible: Product Availability AND Order Changes
- [ ] Dismiss Product Availability screen
- [ ] Product Availability banner/tab gone
- [ ] Order Changes banner/tab still visible
- [ ] Dismiss Order Changes screen
- [ ] Both banners gone

---

### Banner Test 2 — Only Availability Changes

- [ ] Set up only an availability change (Scenario 2)
- [ ] Buyer opens cart
- [ ] Only Product Availability banner/tab visible
- [ ] Order Changes banner/tab NOT visible

---

### Banner Test 3 — Only Order Changes

- [ ] Set up only a price change (Scenario 5)
- [ ] Buyer opens cart
- [ ] Only Order Changes banner/tab visible
- [ ] Product Availability banner/tab NOT visible

---

### Banner Test 4 — Clear All at Once

- [ ] Set up both types of changes
- [ ] Buyer opens cart, taps the main "Your order has been updated" dismiss button
- [ ] Both banners gone at once

---

## Auto-Recovery Tests

These verify that when a seller/admin reverses a change **within 7 days**, the buyer's cart automatically recovers without any action from the buyer.

> Recovery only works while the cart item still exists in the DB (within 7 days of being hidden). After 7 days the item is permanently deleted — see Auto-Cleanup Tests below.

| Test | Trigger | Expected Recovery |
| --- | --- | --- |
| Holiday mode off | Seller deactivates holiday mode | Products reappear in cart, notification log deleted |
| Availability back on | Seller toggles product ON | Product reappears, notification log deleted |
| Stock restored | Seller adds stock back | Product reappears, notification log deleted |
| Product approved | Admin approves rejected product | Product reappears, notification log deleted |
| Quantity restored | Seller increases stock back above cart qty | Original quantity visible |

For each: perform the reversal action, then buyer reopens cart — no error banner, item visible again.

---

## Auto-Cleanup Tests (7-day cron — runs daily at 3 AM)

The nightly cleanup does two things in one run:
1. Deletes `CartValidationLog` records older than 7 days — notification banner disappears
2. Permanently deletes `CartItem` rows that have been soft-hidden for 7+ days — product removed from cart forever

---

### Cleanup Test 1 — Notification banner auto-dismissed after 7 days

> Ask a developer to manually set `CartValidationLog.createdAt` to 8 days ago in the DB, then trigger the cron manually or wait for 3 AM.

- [ ] Set up any availability change (e.g. Scenario 2 — toggle product off)
- [ ] Buyer does NOT open cart or dismiss the notification
- [ ] Developer backdates `CartValidationLog.createdAt` to 8 days ago
- [ ] Developer triggers cron or waits for 3 AM
- [ ] Buyer opens cart
- [ ] Notification banner is gone (log deleted by cron)
- [ ] Hidden product still absent from cart

---

### Cleanup Test 2 — Hidden cart item permanently deleted after 7 days

> Ask a developer to set `CartItem.updatedAt` to 8 days ago for a hidden item in the DB, then trigger the cron.

- [ ] Set up Scenario 3 (product out of stock) — item is soft-hidden in buyer's cart
- [ ] Developer backdates `CartItem.updatedAt` to 8 days ago
- [ ] Developer triggers cron or waits for 3 AM
- [ ] Buyer opens cart
- [ ] Product is completely gone from cart — not just hidden, fully removed
- [ ] No notification banner

---

### Cleanup Test 3 — Recovery after 7-day cleanup does NOT restore item

> Confirms that once deleted by the cron, an item cannot come back even if the condition clears.

- [ ] Run Cleanup Test 2 above (item deleted by cron)
- [ ] Seller restocks the product (condition clears)
- [ ] Buyer opens cart
- [ ] Product does NOT reappear in cart
- [ ] No auto-recovery — buyer must manually re-add the product
- [ ] No notification shown

> After 7 days the buyer's intent is considered stale. The buyer re-adds the product manually if still needed.

---

## Test Sign-Off Checklist

| # | Scenario | Pass | Fail | Notes |
| --- | --- | --- | --- | --- |
| 1 | Holiday mode — products removed | ☐ | ☐ | |
| 1R | Holiday mode — products recover | ☐ | ☐ | |
| 2 | Availability OFF — product removed | ☐ | ☐ | |
| 2R | Availability ON — product recovers | ☐ | ☐ | |
| 3 | Out of stock — product removed | ☐ | ☐ | |
| 3R | Restocked — product recovers | ☐ | ☐ | |
| 4 | Quantity reduced to available stock | ☐ | ☐ | |
| 5 | Price increase notification | ☐ | ☐ | |
| 6 | Price decrease notification | ☐ | ☐ | |
| 7 | Offer expiry — price increase | ☐ | ☐ | |
| 8 | MOQ changed — flagged in Order Changes | ☐ | ☐ | |
| 9 | Admin rejection — product removed | ☐ | ☐ | |
| 9R | Admin approval — product recovers | ☐ | ☐ | |
| 10 | Admin violation — permanent removal | ☐ | ☐ | |
| 11 | Seller edits published product — goes Pending | ☐ | ☐ | |
| 11R | Admin re-approves — product recovers in cart | ☐ | ☐ | |
| O1 | Place order — price changed mid-flow | ☐ | ☐ | |
| O2 | Place order — out-of-stock mid-flow | ☐ | ☐ | |
| O3 | Place order — multiple changes | ☐ | ☐ | |
| B1 | Both banners shown independently | ☐ | ☐ | |
| B2 | Only availability banner | ☐ | ☐ | |
| B3 | Only order changes banner | ☐ | ☐ | |
| B4 | Dismiss both at once | ☐ | ☐ | |
| C1 | 7-day cron — notification banner auto-dismissed | ☐ | ☐ | |
| C2 | 7-day cron — hidden cart item permanently deleted | ☐ | ☐ | |
| C3 | Recovery after 7-day deletion does not restore item | ☐ | ☐ | |

---

## Common Issues

| Issue | What to check |
| --- | --- |
| Banner appears but cart still shows the removed product | Product soft-hide may not have fired — verify Redis and BullMQ are running |
| No banner after seller changes price | Wait 2–3 seconds for background job to process, then refresh cart |
| Product does not recover after reversal | Verify seller action was saved and condition is fully cleared. Also confirm the item was hidden less than 7 days ago (not already deleted by cron) |
| Product recovered but notification banner still shows | Recovery should clean the log automatically — report to dev team if banner persists |
| Order placed despite changed price | Final validation guard may not be running — report to dev team |
| Banner keeps reappearing after dismissal | Dismissal may not be wiring correctly to the UI — report to dev team |
| Product gone from cart after 7+ days even after seller restocked | Expected behaviour — item was deleted by the 7-day cron. Buyer must re-add manually |

---

> **Note for testers:** Always wait 2–3 seconds after a seller/admin action before opening the buyer cart. The system processes changes via background jobs (BullMQ) which are near-instant but not synchronous.
