import { OrderStatus } from '@prisma/client';

const NO_ESTIMATE_STATUSES = new Set<OrderStatus>([
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
  OrderStatus.REJECTED,
  OrderStatus.EXPIRED,
  OrderStatus.DELIVERY_FAILED,
]);

function addBusinessDays(date: Date, days: number): Date {
  const result = new Date(date);
  let added = 0;
  while (added < days) {
    result.setDate(result.getDate() + 1);
    if (result.getDay() !== 0) added++;
  }
  return result;
}

export function computeEstimatedDelivery(
  status: OrderStatus,
  createdAt: Date,
  sellerAcceptDays: number,
  sellerShipDays: number,
  deliveryDays: number,
): { earliest: string; latest: string } | null {
  if (NO_ESTIMATE_STATUSES.has(status)) return null;
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return {
    earliest: fmt(addBusinessDays(createdAt, sellerAcceptDays + deliveryDays)),
    latest: fmt(
      addBusinessDays(
        createdAt,
        sellerAcceptDays + sellerShipDays + deliveryDays,
      ),
    ),
  };
}

const ORDER_STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  [OrderStatus.PENDING]:
    'The order has been placed and is awaiting seller confirmation',
  [OrderStatus.PROCESSING]:
    'The seller has accepted the order and is preparing it for shipping',
  [OrderStatus.READY_TO_SHIP]:
    'The order is packed and ready for courier pickup',
  [OrderStatus.SHIPPED]: 'The order has been handed over to the courier',
  [OrderStatus.DELIVERED]: 'The order has been delivered successfully',
  [OrderStatus.REJECTED]:
    'This order has been rejected and will no longer be processed',
  [OrderStatus.CANCELLED]:
    'This order has been cancelled and will no longer be processed',
  [OrderStatus.EXPIRED]: 'This order has expired and been cancelled',
  [OrderStatus.DELIVERY_FAILED]:
    'All delivery attempts have failed — the package is being returned to the seller',
  [OrderStatus.RETURNING]: 'The package is being returned to the seller',
  [OrderStatus.RETURNED]: 'The package has been returned to the seller',
};

export function orderStatusDescription(status: OrderStatus): string {
  return ORDER_STATUS_DESCRIPTIONS[status] ?? status;
}
