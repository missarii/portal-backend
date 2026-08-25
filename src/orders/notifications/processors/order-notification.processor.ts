import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SellerOrderEmailsService } from '../../../seller-orders/services/seller-order-emails.service';
import { OrderEmailsService } from '../../buyer/order-emails.service';
import {
  BUYER_ORDER_PLACED_JOB,
  BuyerOrderPlacedEmailJobData,
  ORDER_NOTIFICATION_QUEUE,
  SELLER_NEW_ORDER_JOB,
  SellerNewOrderEmailJobData,
} from '../services/order-notification-queue.service';

type OrderNotificationJobData =
  | SellerNewOrderEmailJobData
  | BuyerOrderPlacedEmailJobData;

@Processor(ORDER_NOTIFICATION_QUEUE)
export class OrderNotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(OrderNotificationProcessor.name);

  constructor(
    private readonly sellerEmails: SellerOrderEmailsService,
    private readonly buyerEmails: OrderEmailsService,
  ) {
    super();
  }

  async process(job: Job<OrderNotificationJobData>): Promise<void> {
    try {
      switch (job.name) {
        case SELLER_NEW_ORDER_JOB:
          await this.sendSellerEmail(job.data as SellerNewOrderEmailJobData);
          return;
        case BUYER_ORDER_PLACED_JOB:
          await this.sendBuyerEmail(job.data as BuyerOrderPlacedEmailJobData);
          return;
        default:
          throw new Error(`Unsupported order notification job "${job.name}"`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `Order notification job ${job.id} failed on attempt ${job.attemptsMade + 1}: ${message}`,
        stack,
      );
      throw error;
    }
  }

  private async sendSellerEmail(
    data: SellerNewOrderEmailJobData,
  ): Promise<void> {
    const sent = await this.sellerEmails.sendNewOrderEmail(
      data.sellerId,
      data.orderId,
      data.items,
      data.orderData,
    );
    if (!sent) {
      throw new Error(
        `Seller new-order email was not accepted for ${data.orderId}`,
      );
    }
  }

  private async sendBuyerEmail(
    data: BuyerOrderPlacedEmailJobData,
  ): Promise<void> {
    const sent = await this.buyerEmails.sendOrderPlacedEmail(
      data.email,
      data.buyerName,
      data.data,
    );
    if (!sent) {
      throw new Error(
        `Buyer order-placed email was not accepted for ${data.orderId}`,
      );
    }
  }
}
