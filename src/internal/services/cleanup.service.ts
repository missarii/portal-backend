import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CleanupService {
    constructor(private readonly prisma: PrismaService) {}

    async cleanupBuyerOrders(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException(`User ${userId} not found`);

        const purchases = await this.prisma.purchase.findMany({
            where: { userId },
            select: { id: true },
        });
        const purchaseIds = purchases.map(o => o.id);

        if (purchaseIds.length === 0) {
            return { message: 'No orders found for this buyer', deleted: { orders: 0, orderItems: 0, trackingEvents: 0 } };
        }

        const orders = await this.prisma.order.findMany({
            where: { purchaseId: { in: purchaseIds } },
            select: { id: true },
        });
        const orderIds = orders.map(s => s.id);

        const [payouts, koombiyoOrders, koombiyoWaybills, trackingEvents, items, deletedOrders, deletedPurchases] = await this.prisma.$transaction([
            this.prisma.payout.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.koombiyoOrder.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.koombiyoWaybill.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.orderTrackingEvent.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.order.deleteMany({ where: { id: { in: orderIds } } }),
            this.prisma.purchase.deleteMany({ where: { id: { in: purchaseIds } } }),
        ]);

        return {
            message: `Orders for buyer ${userId} cleaned up successfully`,
            deleted: {
                purchases: deletedPurchases.count,
                orders: deletedOrders.count,
                orderItems: items.count,
                trackingEvents: trackingEvents.count,
                payouts: payouts.count,
                koombiyoOrders: koombiyoOrders.count,
                koombiyoWaybills: koombiyoWaybills.count,
            },
        };
    }

    async cleanupSellerOrders(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException(`Seller ${sellerId} not found`);

        const orders = await this.prisma.order.findMany({
            where: { sellerId },
            select: { id: true },
        });
        const orderIds = orders.map(s => s.id);

        if (orderIds.length === 0) {
            return { message: 'No orders found for this seller', deleted: { orders: 0, orderItems: 0, trackingEvents: 0 } };
        }

        const [payouts, koombiyoOrders, koombiyoWaybills, trackingEvents, items, deletedOrders] = await this.prisma.$transaction([
            this.prisma.payout.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.koombiyoOrder.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.koombiyoWaybill.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.orderTrackingEvent.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.orderItem.deleteMany({ where: { orderId: { in: orderIds } } }),
            this.prisma.order.deleteMany({ where: { id: { in: orderIds } } }),
        ]);

        return {
            message: `Orders for seller ${sellerId} cleaned up successfully`,
            deleted: {
                orders: deletedOrders.count,
                orderItems: items.count,
                trackingEvents: trackingEvents.count,
                payouts: payouts.count,
                koombiyoOrders: koombiyoOrders.count,
                koombiyoWaybills: koombiyoWaybills.count,
            },
        };
    }

    async cleanupSellerProducts(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException(`Seller ${sellerId} not found`);

        const deleted = await this.prisma.product.deleteMany({ where: { sellerId } });

        return {
            message: `Products for seller ${sellerId} cleaned up successfully`,
            deleted: { products: deleted.count },
        };
    }
}
