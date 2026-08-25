import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import type { OrderEmailsService } from '../../buyer/order-emails.service';

export const ORDER_NOTIFICATION_QUEUE = 'order-notifications';
export const SELLER_NEW_ORDER_JOB = 'seller-new-order';
export const BUYER_ORDER_PLACED_JOB = 'buyer-order-placed';

export interface SellerNewOrderEmailJobData {
  sellerId: string;
  orderId: string;
  items: Array<{
    productName: string;
    variantName: string | null;
    variantOptions: Array<{ levelName: string; value: string }> | null;
    imageUrl: string | null;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  orderData: {
    orderId: string;
    createdAt: Date;
    subtotal: number;
    shippingFee: number;
    total: number;
  };
}

export interface BuyerOrderPlacedEmailJobData {
  email: string;
  buyerName: string;
  orderId: string;
  data: Parameters<OrderEmailsService['sendOrderPlacedEmail']>[2];
}

@Injectable()
export class OrderNotificationQueueService {
  private readonly logger = new Logger(OrderNotificationQueueService.name);

  constructor(
    @InjectQueue(ORDER_NOTIFICATION_QUEUE)
    private readonly notificationQueue: Queue,
  ) {}

  async enqueueOrderPlacedEmails(
    sellerEmails: SellerNewOrderEmailJobData[],
    buyerEmails: BuyerOrderPlacedEmailJobData[],
  ): Promise<void> {
    const jobs = [
      ...sellerEmails.map((data) => ({
        name: SELLER_NEW_ORDER_JOB,
        data,
        opts: {
          jobId: `seller-new-order-${data.orderId}`,
        },
      })),
      ...buyerEmails.map((data) => ({
        name: BUYER_ORDER_PLACED_JOB,
        data,
        opts: {
          jobId: `buyer-order-placed-${data.orderId}`,
        },
      })),
    ];

    if (jobs.length === 0) return;

    try {
      await this.notificationQueue.addBulk(
        jobs.map((job) => ({
          ...job,
          opts: {
            ...job.opts,
            attempts: 3,
            backoff: { type: 'exponential', delay: 30_000 },
            removeOnComplete: true,
            removeOnFail: false,
          },
        })),
      );
    } catch (error) {
      // The purchase is already committed. Never report checkout failure after
      // a successful commit merely because the notification queue is unavailable.
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `Order placed, but notification jobs could not be queued: ${message}`,
        stack,
      );
    }
  }
}
