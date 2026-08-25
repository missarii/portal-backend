import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';
import { orderStatusDescription } from '../orders/utils/order-status.util';

const TO_SHIP_STATUSES = [OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.READY_TO_SHIP];
const TO_RECEIVE_STATUSES = [OrderStatus.SHIPPED];
const DELIVERED_STATUSES = [OrderStatus.DELIVERED];

const STATUS_LABELS: Record<OrderStatus, string> = {
    [OrderStatus.PENDING]:         'Order Placed',
    [OrderStatus.PROCESSING]:      'Being Prepared',
    [OrderStatus.READY_TO_SHIP]:   'Ready to Ship',
    [OrderStatus.SHIPPED]:         'On the Way',
    [OrderStatus.DELIVERED]:       'Delivered',
    [OrderStatus.REJECTED]:        'Rejected',
    [OrderStatus.CANCELLED]:       'Cancelled',
    [OrderStatus.EXPIRED]:         'Expired',
    [OrderStatus.DELIVERY_FAILED]: 'Delivery Failed',
    [OrderStatus.RETURNING]:       'Returning to Seller',
    [OrderStatus.RETURNED]:        'Returned to Seller',
};

@Injectable()
export class BuyerAccountService {
    constructor(private readonly prisma: PrismaService) {}

    async getAccountSummary(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { userId: true, fullName: true, profilePictureUrl: true },
        });
        if (!user) throw new NotFoundException('User not found');

        const baseWhere = { purchase: { userId } };

        const [toShipCount, toReceiveCount, deliveredCount, recentOrders] = await Promise.all([
            this.prisma.order.count({ where: { ...baseWhere, status: { in: TO_SHIP_STATUSES } } }),
            this.prisma.order.count({ where: { ...baseWhere, status: { in: TO_RECEIVE_STATUSES } } }),
            this.prisma.order.count({ where: { ...baseWhere, status: { in: DELIVERED_STATUSES } } }),
            this.prisma.order.findMany({
                where: baseWhere,
                orderBy: { createdAt: 'desc' },
                take: 4,
                select: {
                    id: true,
                    orderId: true,
                    status: true,
                    createdAt: true,
                    purchase: { select: { id: true, purchaseId: true } },
                    items: {
                        take: 1,
                        select: { imageUrl: true, productName: true },
                    },
                },
            }),
        ]);

        return {
            profile: {
                userId: user.userId,
                fullName: user.fullName,
                profilePictureUrl: user.profilePictureUrl,
            },
            orderCounts: {
                toShip: toShipCount,
                toReceive: toReceiveCount,
                delivered: deliveredCount,
            },
            recentOrders: recentOrders.map(s => ({
                id: s.id,
                orderId: s.orderId,
                purchaseId: s.purchase.purchaseId,
                status: s.status,
                statusLabel: STATUS_LABELS[s.status],
                statusDescription: orderStatusDescription(s.status),
                imageUrl: s.items[0]?.imageUrl ?? null,
                productName: s.items[0]?.productName ?? null,
                createdAt: s.createdAt,
            })),
        };
    }
}
