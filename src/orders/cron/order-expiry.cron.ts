import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  OrderStatus,
  CancelledBy,
  OrderEventType,
  OrderItemStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../services/orders.service';
import { OrderEmailsService } from '../buyer/order-emails.service';
import { SellerOrderEmailsService } from '../../seller-orders/services/seller-order-emails.service';

@Injectable()
export class OrderExpiryCron {
  private readonly logger = new Logger(OrderExpiryCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
    private readonly orderEmailsService: OrderEmailsService,
    private readonly sellerOrderEmailsService: SellerOrderEmailsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireOverdueOrders() {
    const now = new Date();

    const pendingExpired = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.PENDING,
        acceptDeadline: { lt: now },
      },
      include: {
        items: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            quantity: true,
            stockRestored: true,
          },
        },
      },
    });

    const processingExpired = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.PROCESSING,
        shipByDeadline: { lt: now },
      },
      include: {
        items: {
          select: {
            id: true,
            productId: true,
            variantId: true,
            quantity: true,
            stockRestored: true,
          },
        },
      },
    });

    const expired = [...pendingExpired, ...processingExpired];

    if (expired.length === 0) return;

    this.logger.log(`Expiring ${expired.length} overdue order(s)`);

    for (const order of expired) {
      try {
        const isPending = order.status === OrderStatus.PENDING;
        await this.prisma.$transaction(async (tx) => {
          for (const item of order.items) {
            await this.ordersService.restoreStock(tx, item as any);
            await tx.orderItem.update({
              where: { id: item.id },
              data: {
                stockRestored: true,
                status: OrderItemStatus.CANCELLED,
                cancelledBy: CancelledBy.SYSTEM,
                cancellationNote: isPending
                  ? 'Seller did not respond within 24 hours'
                  : 'Seller did not ship within the required time',
              },
            });
          }

          await tx.order.update({
            where: { id: order.id },
            data: {
              status: OrderStatus.EXPIRED,
              statusUpdatedAt: new Date(),
              cancelledBy: CancelledBy.SYSTEM,
              cancellationNote: isPending
                ? 'Seller did not accept within the required time'
                : 'Seller did not ship within the required time',
            },
          });

          await tx.orderTrackingEvent.create({
            data: {
              orderId: order.id,
              eventType: OrderEventType.ORDER_EXPIRED,
              description: isPending
                ? 'The order has expired and been cancelled because it was not accepted within the required 24 hour period'
                : 'The order has expired and been cancelled because it was not shipped within the required time',
            },
          });
        });

        if (isPending) {
          await this.orderEmailsService.sendOrderExpiredEmail(order.id);
          await this.sellerOrderEmailsService.sendOrderExpiredToSellerEmail(order.id);
        } else {
          await this.orderEmailsService.sendOrderExpiredForProcessingEmail(
            order.id,
          );
          await this.sellerOrderEmailsService.sendOrderExpiredForProcessingToSellerEmail(order.id);
        }
      } catch (err) {
        this.logger.error(
          `Failed to expire order ${order.id}: ${(err as Error).message}`,
        );
      }
    }
  }
}
