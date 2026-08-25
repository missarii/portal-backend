import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OrderStatus, SellerStatus } from '@prisma/client';

export interface BlockingReason {
  code: string;
  message: string;
  count?: number;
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
export class SellerEligibilityService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluate(sellerId: string): Promise<EligibilityResult> {
    const reasons: BlockingReason[] = [];

    const [activeOrders, seller] = await Promise.all([
      this.prisma.order.count({
        where: { sellerId, status: { in: ACTIVE_ORDER_STATUSES } },
      }),
      this.prisma.sellerAccount.findUnique({
        where: { id: sellerId },
        select: { claimedBy: true, status: true },
      }),
    ]);

    if (activeOrders > 0) {
      reasons.push({
        code: 'ACTIVE_ORDERS',
        message: `You have ${activeOrders} active order(s) to fulfil. Please complete or cancel them first.`,
        count: activeOrders,
      });
    }

    if (seller?.claimedBy) {
      reasons.push({
        code: 'UNDER_REVIEW',
        message: 'Your account is currently under admin review. Please wait until the review is complete.',
      });
    }

    if (seller?.status === SellerStatus.SUSPENDED) {
      reasons.push({
        code: 'SUSPENDED',
        message: 'Your account is suspended. Please contact support before requesting deletion.',
      });
    }

    return {
      eligible: reasons.length === 0,
      blockingReasons: reasons,
    };
  }
}
