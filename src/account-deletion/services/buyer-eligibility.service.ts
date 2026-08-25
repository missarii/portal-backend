import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';

export interface BlockingReason {
  code: string;
  message: string;
  count: number;
}

export interface EligibilityResult {
  eligible: boolean;
  blockingReasons: BlockingReason[];
}

const ACTIVE_ORDER_STATUSES = [
  OrderStatus.PENDING,
  OrderStatus.PROCESSING,
  OrderStatus.READY_TO_SHIP,
  OrderStatus.SHIPPED,
];

@Injectable()
export class BuyerEligibilityService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluate(userId: string): Promise<EligibilityResult> {
    const reasons: BlockingReason[] = [];

    const activeOrders = await this.prisma.order.count({
      where: {
        purchase: { userId },
        status: { in: ACTIVE_ORDER_STATUSES },
      },
    });

    if (activeOrders > 0) {
      reasons.push({
        code: 'ACTIVE_ORDERS',
        message: `You have ${activeOrders} order(s) in progress. Please wait until they are delivered or cancelled.`,
        count: activeOrders,
      });
    }

    return {
      eligible: reasons.length === 0,
      blockingReasons: reasons,
    };
  }
}
