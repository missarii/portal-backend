import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { OrderStatus, OrderEventType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PayoutInitiationService } from '../../payouts/services/payout-initiation.service';

const DELIVERY_EVENT_TYPES = [
    OrderEventType.OUT_FOR_DELIVERY,
    OrderEventType.OUT_FOR_DELIVERY_ATTEMPT_2,
    OrderEventType.OUT_FOR_DELIVERY_ATTEMPT_3,
] as const;

const DELIVERY_DESCRIPTIONS = [
    '[TEST] The order is on its way to the delivery address',
    '[TEST] Second delivery attempt — on its way to the delivery address again',
    '[TEST] Third and final delivery attempt — on its way to the delivery address',
] as const;

const FAILED_DESCRIPTIONS = [
    '[TEST] Customer not reachable',
    '[TEST] Customer not available at the address',
    '[TEST] Incorrect or incomplete address',
] as const;

@Injectable()
export class SimulateService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly payoutInitiation: PayoutInitiationService,
    ) {}

    async markShipped(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.READY_TO_SHIP) {
            throw new BadRequestException('Order must be READY_TO_SHIP to mark as SHIPPED');
        }

        await this.prisma.$transaction(async tx => {
            await tx.order.update({
                where: { id: orderId },
                data: { status: OrderStatus.SHIPPED, statusUpdatedAt: new Date() },
            });
            await tx.orderTrackingEvent.create({
                data: {
                    orderId,
                    eventType: OrderEventType.SHIPPED,
                    description: '[TEST] The order has been handed over to the courier',
                },
            });
        });

        return { message: `Order ${orderId} marked as SHIPPED` };
    }

    async markInTransit(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to add an in-transit event');
        }

        await this.prisma.orderTrackingEvent.create({
            data: {
                orderId,
                eventType: OrderEventType.IN_TRANSIT,
                description: '[TEST] The order is moving between logistics hubs',
            },
        });

        return { message: `In-transit event added for order ${orderId}` };
    }

    async markOutForDelivery(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to mark as out for delivery');
        }

        const attemptIndex = await this.currentDeliveryAttemptIndex(orderId);
        if (attemptIndex >= 3) {
            throw new BadRequestException('Maximum of 3 delivery attempts reached');
        }

        await this.prisma.orderTrackingEvent.create({
            data: {
                orderId,
                eventType: DELIVERY_EVENT_TYPES[attemptIndex],
                description: DELIVERY_DESCRIPTIONS[attemptIndex],
            },
        });

        return { message: `Order ${orderId} marked as out for delivery (attempt ${attemptIndex + 1})` };
    }

    async markDeliveryFailed(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to mark delivery as failed');
        }

        const attemptIndex = await this.currentDeliveryAttemptIndex(orderId);
        if (attemptIndex === 0) {
            throw new BadRequestException('Call out-for-delivery before marking delivery as failed');
        }

        const failedAttemptIndex = attemptIndex - 1;
        const isFinal = failedAttemptIndex === 2;

        await this.prisma.$transaction(async tx => {
            await tx.orderTrackingEvent.create({
                data: {
                    orderId,
                    eventType: OrderEventType.DELIVERY_FAILED,
                    description: FAILED_DESCRIPTIONS[failedAttemptIndex],
                },
            });

            if (isFinal) {
                await tx.order.update({
                    where: { id: orderId },
                    data: { status: OrderStatus.DELIVERY_FAILED, statusUpdatedAt: new Date() },
                });
                await tx.orderTrackingEvent.create({
                    data: {
                        orderId,
                        eventType: OrderEventType.RETURN_TO_SELLER,
                        description: '[TEST] The order is returning due to failed delivery',
                    },
                });
            } else {
                await tx.orderTrackingEvent.create({
                    data: {
                        orderId,
                        eventType: OrderEventType.DELIVERY_RESCHEDULED,
                        description: '[TEST] Delivery has been rescheduled for the next available slot',
                    },
                });
            }
        });

        return {
            message: isFinal
                ? `Order ${orderId} marked as DELIVERY_FAILED — returning to seller`
                : `Order ${orderId} delivery failed (attempt ${failedAttemptIndex + 1}) — rescheduled`,
        };
    }

    async markReadyForPickup(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to mark as ready for pickup');
        }

        await this.prisma.orderTrackingEvent.create({
            data: {
                orderId,
                eventType: OrderEventType.READY_FOR_PICKUP,
                description: '[TEST] The order is now ready to be collected from the pickup point',
            },
        });

        return { message: `Order ${orderId} marked as ready for pickup` };
    }

    async markNotCollected(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to mark as not collected');
        }

        const hasReadyForPickup = await this.prisma.orderTrackingEvent.count({
            where: { orderId, eventType: OrderEventType.READY_FOR_PICKUP },
        });
        if (hasReadyForPickup === 0) {
            throw new BadRequestException('Mark as ready-for-pickup before marking as not collected');
        }

        await this.prisma.orderTrackingEvent.create({
            data: {
                orderId,
                eventType: OrderEventType.ORDER_NOT_COLLECTED,
                description: '[TEST] The pickup window was missed. Please contact support for assistance',
            },
        });

        return { message: `Not-collected event added for order ${orderId}` };
    }

    async markDelivered(orderId: string) {
        const order = await this.findOrder(orderId);
        if (order.status !== OrderStatus.SHIPPED) {
            throw new BadRequestException('Order must be SHIPPED to mark as DELIVERED');
        }

        await this.prisma.$transaction(async tx => {
            await tx.order.update({
                where: { id: orderId },
                data: { status: OrderStatus.DELIVERED, statusUpdatedAt: new Date(), codCollected: true },
            });
            await tx.orderTrackingEvent.create({
                data: {
                    orderId,
                    eventType: OrderEventType.DELIVERED,
                    description: '[TEST] Package successfully delivered',
                },
            });
        });

        void this.payoutInitiation.initiatePayout(orderId);

        return { message: `Order ${orderId} marked as DELIVERED` };
    }

    private async findOrder(orderId: string) {
        const order = await this.prisma.order.findUnique({ where: { id: orderId } });
        if (!order) throw new NotFoundException('Order not found');
        return order;
    }

    private async currentDeliveryAttemptIndex(orderId: string): Promise<number> {
        return this.prisma.orderTrackingEvent.count({
            where: {
                orderId,
                eventType: { in: [...DELIVERY_EVENT_TYPES] },
            },
        });
    }
}
