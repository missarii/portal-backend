# Buyer Order Email Scenarios

This document summarizes all buyer-facing order emails currently implemented in the system and the exact scenarios that trigger each one.

## Relevant files

- [src/orders/buyer/order-emails.service.ts](../src/orders/buyer/order-emails.service.ts)
- [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts)
- [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- [src/orders/cron/order-expiry.cron.ts](../src/orders/cron/order-expiry.cron.ts)
- [src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts](../src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts)

---

## Full order lifecycle and decision logic

The system sends buyer emails across the order lifecycle in these main stages:

1. Buyer places order
2. Seller reviews the order
3. Seller accepts, partially accepts, rejects, or partially rejects
4. Buyer may cancel some or all items
5. System expiry and logistics events can also trigger buyer emails
6. Final delivery or failed-delivery events trigger post-shipment notifications

Core decision logic in the seller review flow:

```ts
if (hasAccepted) {
  if (isMixedWithCancellations) {
    await this.orderEmailsService.sendOrderPartiallyAcceptedWithCancellationsEmail(orderId);
  } else if (isPartial) {
    await this.orderEmailsService.sendOrderPartiallyAcceptedEmail(orderId);
  } else {
    await this.orderEmailsService.sendOrderAcceptedEmail(orderId);
  }
} else {
  await this.orderEmailsService.sendOrderRejectedEmail(orderId);
}
```

Buyer-side cancellation flow:

```ts
if (allCancelled) {
  await this.orderEmailsService.sendOrderCancelledEmail(order.id);
} else if (hasCancelledItems) {
  await this.orderEmailsService.sendOrderPartiallyCancelledEmail(order.id);
}
```

Seller partial rejection flow:

```ts
if (stillActiveAfter.length === 0) {
  await this.orderEmailsService.sendOrderRejectedEmail(orderId);
} else {
  await this.orderEmailsService.sendOrderPartiallyRejectedEmail(orderId);
}
```

Expiry flow:

```ts
if (isPending) {
  await this.orderEmailsService.sendOrderExpiredEmail(order.id);
} else {
  await this.orderEmailsService.sendOrderExpiredForProcessingEmail(order.id);
}
```

Logistics delivery update flow:

```ts
if (DELIVERY_TERMINAL_STATUS_IDS.has(status_id)) {
  void this.orderEmailsService.sendOrderDeliveredEmail(order.id);
} else if (FAILED_STATUS_IDS.has(status_id)) {
  void this.orderEmailsService.sendOrderDeliveryFailedEmail(order.id);
}
```

---

## Email summary table

| Scenario | Method | Trigger | Source |
|---|---|---|---|
| Order placed | `sendOrderPlacedEmail` | Buyer creates purchase | [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts) |
| Entire order accepted | `sendOrderAcceptedEmail` | Seller accepts all items | [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts) |
| Partial acceptance | `sendOrderPartiallyAcceptedEmail` | Some items accepted, others rejected | [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts) |
| Mixed accepted + cancellations/rejections | `sendOrderPartiallyAcceptedWithCancellationsEmail` | Some accepted while others are cancelled/rejected in the same decision | [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts) |
| Entire order cancelled by buyer | `sendOrderCancelledEmail` | All items cancelled by buyer | [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts) |
| Partial cancellation by buyer | `sendOrderPartiallyCancelledEmail` | Only some items cancelled by buyer | [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts) |
| Entire order rejected by seller | `sendOrderRejectedEmail` | Seller rejects all items | [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts) |
| Partial rejection by seller | `sendOrderPartiallyRejectedEmail` | Some items rejected, others still active | [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts) |
| Order expired before seller decision | `sendOrderExpiredEmail` | Order not accepted within required timeframe | [src/orders/cron/order-expiry.cron.ts](../src/orders/cron/order-expiry.cron.ts) |
| Order expired while processing/after shipping window | `sendOrderExpiredForProcessingEmail` | Seller did not ship within required processing time | [src/orders/cron/order-expiry.cron.ts](../src/orders/cron/order-expiry.cron.ts) |
| Order delivered | `sendOrderDeliveredEmail` | Logistics terminal status indicates delivery completed | [src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts](../src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts) |
| Delivery failed | `sendOrderDeliveryFailedEmail` | Logistics status indicates delivery failed | [src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts](../src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts) |

---

## 1) Order placed email

- Method: `sendOrderPlacedEmail`
- Trigger: Buyer successfully creates a purchase
- Source: [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts)
- Description:
  - Sent immediately after order creation
  - Confirms the order was received
  - Tells buyer the seller will review within 24 hours
  - Payment and delivery info are included in the email context

Typical message:
- “Your order has been placed”
- “The seller will review your order within 24 hours”
- “We will notify you once it is accepted and when it is on its way”

---

## 2) Order accepted email

- Method: `sendOrderAcceptedEmail`
- Trigger: Seller accepts the entire order
- Source: [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- Description:
  - All items are accepted
  - Seller is moving the order into production / fulfillment
  - Buyer is informed that processing has started

Typical message:
- “Your order has been accepted”
- “The seller will now prepare your order for shipment”

---

## 3) Partial acceptance email

- Method: `sendOrderPartiallyAcceptedEmail`
- Trigger: Some items accepted, some rejected
- Source: [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- Description:
  - Seller accepted only part of the order
  - Remaining items were rejected and will not continue
  - Accepted items remain in the processing flow

Typical message:
- “Some items in your order were accepted and others were rejected”
- “Accepted items will continue to be processed”

---

## 4) Mixed accepted + cancellations/rejections email

- Method: `sendOrderPartiallyAcceptedWithCancellationsEmail`
- Trigger: Some items are accepted while others are cancelled or rejected in the same seller decision stage
- Source: [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- Description:
  - Mixed-status order state
  - Buyer sees accepted items separately from cancelled / rejected items
  - This covers the “not fully accepted but also not fully rejected” edge case

Typical message:
- “Some items in your order were accepted and others cancelled or rejected”
- “The accepted items will continue to be processed”

---

## 5) Entire order cancelled by buyer email

- Method: `sendOrderCancelledEmail`
- Trigger: Buyer cancels the entire order
- Source: [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts)
- Description:
  - Sent when all order items are cancelled
  - Order is no longer active
  - Buyer is informed no further action is required

Typical message:
- “Your order has been cancelled”
- “You don't need to take any further action for this order”

---

## 6) Partial cancellation by buyer email

- Method: `sendOrderPartiallyCancelledEmail`
- Trigger: Buyer cancels only some items while keeping the order active
- Source: [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts)
- Description:
  - Remaining items continue normally
  - Cancelled items are shown in a separate section in the email

Typical message:
- “Your order has been partially cancelled”
- “Cancelled items are listed with the remaining order items”

---

## 7) Entire order rejected by seller email

- Method: `sendOrderRejectedEmail`
- Trigger: Seller rejects the entire order
- Source: [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- Description:
  - Sent when `hasAccepted` is false and no items remain active
  - This means the seller rejected all items
  - This is a seller-side rejection, not a buyer-initiated cancellation

Typical message:
- “Your order has been rejected”
- “The order will not be processed further”
- “We’re sorry that your order couldn’t be completed this time”

This email is definitely implemented and available in the code.

---

## 8) Partial rejection by seller email

- Method: `sendOrderPartiallyRejectedEmail`
- Trigger: Seller rejects some items but at least one item remains active
- Source: [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)
- Description:
  - Some items are rejected
  - Other items continue processing normally
  - The email includes the remaining active items and the rejected items separately

Typical message:
- “Some items in your order have been rejected”
- “Any remaining items will continue to be processed”

---

## 9) Expired before seller decision

- Method: `sendOrderExpiredEmail`
- Trigger: Order not accepted by seller within the required time window while still pending
- Source: [src/orders/cron/order-expiry.cron.ts](../src/orders/cron/order-expiry.cron.ts)
- Description:
  - The order expires when the seller does not accept it in time
  - The buyer is notified that the order has expired
  - No further action is required

Typical message:
- “Your order has expired”
- “The seller did not accept the order within the required time”

---

## 10) Expired while in processing / shipping window

- Method: `sendOrderExpiredForProcessingEmail`
- Trigger: Seller accepted the order but did not ship it within the required processing time
- Source: [src/orders/cron/order-expiry.cron.ts](../src/orders/cron/order-expiry.cron.ts)
- Description:
  - Order expired after being accepted but before shipment/processing completion
  - Buyer is notified that the order expired during processing

Typical message:
- “Your order has expired”
- “The order was not shipped within the required time”

---

## 11) Delivered email

- Method: `sendOrderDeliveredEmail`
- Trigger: Logistics service marks the order as delivered
- Source: [src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts](../src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts)
- Description:
  - Sent when the delivery status is a terminal delivered state
  - Includes shipping/payment details and item list
  - Informs buyer their order arrived successfully

Typical message:
- “Your order has been delivered”
- “We hope everything arrived safely and that you're happy with your order”

---

## 12) Delivery failed email

- Method: `sendOrderDeliveryFailedEmail`
- Trigger: Logistics service marks the delivery as failed
- Source: [src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts](../src/logistics/koombiyo/webhook/koombiyo-webhook.service.ts)
- Description:
  - Sent when the delivery status is a failed state
  - Buyer is told delivery was unsuccessful
  - The order is marked as delivery failed

Typical message:
- “Delivery of your order has failed”
- “Unfortunately we were unable to deliver your order”

---

## Seller rejection vs buyer cancellation distinction

This is the most important practical distinction in the codebase:

### Seller rejection
- Happens when the seller rejects all items or rejects item(s) after review
- Email types:
  - `sendOrderRejectedEmail` for full rejection
  - `sendOrderPartiallyRejectedEmail` for partial rejection
- Triggered from the seller review flow in [src/seller-orders/services/seller-orders.service.ts](../src/seller-orders/services/seller-orders.service.ts)

### Buyer cancellation
- Happens when the buyer cancels selected items or the whole order
- Email types:
  - `sendOrderCancelledEmail` for full cancellation
  - `sendOrderPartiallyCancelledEmail` for partial cancellation
- Triggered from buyer-side order actions in [src/orders/services/orders.service.ts](../src/orders/services/orders.service.ts)

So the same order can end up in different outcomes depending on who initiates the final state:

- seller rejects order = rejected email
- buyer cancels items = cancelled email(s)
- order expires due to timeout = expired email
- logistics marks delivered = delivered email
- logistics marks failed = delivery failed email

---

## Final conclusion

Buyer-side order emails currently cover the full practical lifecycle of an order, including the additional templates added later in the code:

- placed
- accepted
- partially accepted
- mixed accepted + cancelled/rejected
- fully cancelled
- partially cancelled
- fully rejected by seller
- partially rejected by seller
- expired before acceptance
- expired in processing
- delivered
- delivery failed

The seller-rejects-the-entire-order email is available and confirmed in the actual code path, and the broader email set is now reflected in this document.
