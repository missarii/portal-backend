import { OrderEventType, OrderStatus } from '@prisma/client';

export interface KoombiyoStatusMapping {
    orderStatus: OrderStatus;
    eventType: OrderEventType;
    description: string;
}

export const KOOMBIYO_STATUS_MAP: Record<number, KoombiyoStatusMapping> = {
    1: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order is being processed by Koombiyo',
    },
    2: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.SHIPPED,
        description: 'Order has been collected by Koombiyo',
    },
    3: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order dispatched to destination',
    },
    4: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order received at destination hub',
    },
    5: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.OUT_FOR_DELIVERY,
        description: 'Order is out for delivery',
    },
    6: {
        orderStatus: OrderStatus.DELIVERED,
        eventType: OrderEventType.DELIVERED,
        description: 'Order has been delivered successfully',
    },
    7: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.DELIVERY_RESCHEDULED,
        description: 'Delivery has been rescheduled',
    },
    8: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.OUT_FOR_DELIVERY,
        description: 'Order partially delivered — out for delivery again',
    },
    9: {
        orderStatus: OrderStatus.RETURNING,
        eventType: OrderEventType.RETURN_TO_SELLER,
        description: 'Order is being returned to the seller',
    },
    10: {
        orderStatus: OrderStatus.DELIVERY_FAILED,
        eventType: OrderEventType.DELIVERY_FAILED,
        description: 'Delivery attempt failed',
    },
    11: {
        orderStatus: OrderStatus.RETURNING,
        eventType: OrderEventType.RETURN_TO_SELLER,
        description: 'Order returned to Koombiyo head office',
    },
    12: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order redirected to different destination',
    },
    13: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order received at Koombiyo head office',
    },
    14: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order received at Koombiyo warehouse',
    },
    15: {
        orderStatus: OrderStatus.DELIVERED,
        eventType: OrderEventType.READY_FOR_PICKUP,
        description: 'Order collected by customer from pickup point',
    },
    16: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order purchased by Koombiyo',
    },
    17: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.OUT_FOR_DELIVERY,
        description: 'Order delivered — awaiting confirmation',
    },
    19: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.OUT_FOR_DELIVERY,
        description: 'Order partially delivered — awaiting confirmation',
    },
    22: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order confirmed by branch',
    },
    23: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order on hold',
    },
    25: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order pending different destination routing',
    },
    26: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order under quality check',
    },
    29: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.SHIPPED,
        description: 'Order picked up by Koombiyo rider',
    },
    30: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Exchange collected',
    },
    31: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Exchange received',
    },
    33: {
        orderStatus: OrderStatus.SHIPPED,
        eventType: OrderEventType.IN_TRANSIT,
        description: 'Order under investigation',
    },
};

export const DELIVERY_TERMINAL_STATUS_IDS = new Set([6, 15]);
export const RETURN_STATUS_IDS = new Set([9, 11]);
export const FAILED_STATUS_IDS = new Set([10]);
