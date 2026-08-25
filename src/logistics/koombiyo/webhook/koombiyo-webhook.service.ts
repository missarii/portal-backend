import { Injectable, Logger } from '@nestjs/common';
import {
  DeliveryMode,
  OrderEventType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { PayoutInitiationService } from '../../../payouts/services/payout-initiation.service';
import { OrderEmailsService } from '../../../orders/buyer/order-emails.service';
import { SellerOrderEmailsService } from '../../../seller-orders/services/seller-order-emails.service';
import {
  KOOMBIYO_STATUS_MAP,
  DELIVERY_TERMINAL_STATUS_IDS,
  RETURN_STATUS_IDS,
  FAILED_STATUS_IDS,
} from '../constants/koombiyo-status.map';
import { KoombiyoWebhookPayloadDto } from '../dto/webhook-payload.dto';

@Injectable()
export class KoombiyoWebhookService {
  private readonly logger = new Logger(KoombiyoWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payoutInitiation: PayoutInitiationService,
    private readonly orderEmailsService: OrderEmailsService,
    private readonly sellerOrderEmailsService: SellerOrderEmailsService,
  ) {}

  async handle(payload: KoombiyoWebhookPayloadDto): Promise<void> {
    const { status_id, status, waybill_id, weight, status_date, del_charge } =
      payload;

    const koombiyoOrder = await this.prisma.koombiyoOrder.findUnique({
      where: { waybillNumber: waybill_id },
      include: {
        order: {
          include: {
            purchase: true,
          },
        },
      },
    });

    if (!koombiyoOrder) {
      this.logger.warn(`Webhook received for unknown waybill: ${waybill_id}`);
      return;
    }

    // Idempotency: skip if same status already processed
    if (koombiyoOrder.koombiyoStatusId === status_id) {
      this.logger.log(
        `Webhook status_id=${status_id} already processed for ${waybill_id}. Skipping.`,
      );
      return;
    }

    const mapping = KOOMBIYO_STATUS_MAP[status_id];
    if (!mapping) {
      this.logger.warn(
        `Unknown Koombiyo status_id=${status_id} for waybill ${waybill_id}. Recording raw.`,
      );
      await this.prisma.koombiyoOrder.update({
        where: { id: koombiyoOrder.id },
        data: {
          koombiyoStatusId: status_id,
          koombiyoStatus: status,
          lastStatusAt: status_date ? new Date(status_date) : new Date(),
          ...(weight ? { weight: parseFloat(weight) } : {}),
          ...(del_charge ? { delCharge: parseFloat(del_charge) } : {}),
        },
      });
      return;
    }

    const order = (koombiyoOrder as any).order;
    const purchase = order.purchase;
    const newOrderStatus = mapping.orderStatus;
    const happenedAt = status_date ? new Date(status_date) : new Date();

    await this.prisma.$transaction(async (tx) => {
      // Update KoombiyoOrder record
      await (tx as any).koombiyoOrder.update({
        where: { id: koombiyoOrder.id },
        data: {
          koombiyoStatusId: status_id,
          koombiyoStatus: status,
          lastStatusAt: happenedAt,
          ...(weight ? { weight: parseFloat(weight) } : {}),
          ...(del_charge ? { delCharge: parseFloat(del_charge) } : {}),
        },
      });

      // Update Order status if it changed
      if (order.status !== newOrderStatus) {
        await (tx as any).order.update({
          where: { id: order.id },
          data: { status: newOrderStatus, statusUpdatedAt: happenedAt },
        });
      }

      // Create tracking event
      await (tx as any).orderTrackingEvent.create({
        data: {
          orderId: order.id,
          eventType: mapping.eventType,
          description: mapping.description,
          happenedAt,
        },
      });

      // Special handlers
      if (DELIVERY_TERMINAL_STATUS_IDS.has(status_id)) {
        await this.handleDelivered(tx, order, purchase);
      } else if (RETURN_STATUS_IDS.has(status_id)) {
        await this.handleReturn(tx, order);
      } else if (FAILED_STATUS_IDS.has(status_id)) {
        await this.handleFailed(tx, order);
      }
    });

        // Trigger the full payout pipeline AFTER the webhook transaction commits.
        // initiatePayout() runs the PayoutCalculatorService (commissions, card fee,
        // delivery weight adjustment, breakdown), persists Payout + PayoutBreakdown +
        // PayoutStatusLog, and schedules the BullMQ hold job. It is idempotent — a
        // second delivered webhook for the same order is a no-op. Fire-and-forget so a
        // payout hiccup never fails the webhook ack.
        if (DELIVERY_TERMINAL_STATUS_IDS.has(status_id)) {
          void this.payoutInitiation.initiatePayout(order.id);
          void this.orderEmailsService.sendOrderDeliveredEmail(order.id);
          void this.sellerOrderEmailsService.sendOrderDeliveredToSellerEmail(order.id);
        } else if (FAILED_STATUS_IDS.has(status_id)) {
          void this.orderEmailsService.sendOrderDeliveryFailedEmail(order.id);
          void this.sellerOrderEmailsService.sendOrderDeliveryFailedToSellerEmail(order.id);
        }

    this.logger.log(
      `Webhook processed: waybill=${waybill_id}, status=${status}(${status_id}), order=${order.id}`,
    );
  }

  private async handleDelivered(
    tx: any,
    order: any,
    purchase: any,
  ): Promise<void> {
    // Mark COD as collected and update Purchase payment status.
    // Payout creation is handled separately by PayoutInitiationService after the
    // transaction commits (see handle()).
    if (purchase.paymentMethod === PaymentMethod.CASH_ON_DELIVERY) {
      await tx.order.update({
        where: { id: order.id },
        data: { codCollected: true },
      });
      const allOrders = await tx.order.findMany({
        where: { purchaseId: purchase.id },
        select: { codCollected: true },
      });
      const allCollected = allOrders.every((o: any) => o.codCollected);
      if (allCollected) {
        await tx.purchase.update({
          where: { id: purchase.id },
          data: { paymentStatus: PaymentStatus.PAID },
        });
      }
    }
  }

  private async handleReturn(tx: any, order: any): Promise<void> {
    // Flag payout if exists
    const payout = await tx.payout.findUnique({ where: { orderId: order.id } });
    if (payout) {
      this.logger.log(
        `Order ${order.id} returning — payout ${payout.id} flagged for return deduction`,
      );
    }
  }

  private async handleFailed(tx: any, order: any): Promise<void> {
    this.logger.log(`Delivery failed for order ${order.id}`);
  }
}
