import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { PayoutStatus } from '@prisma/client';
import { SellerPayoutsQueryDto, SellerPayoutSort } from './dto/seller-payouts-query.dto';

@Injectable()
export class SellerPayoutsService {
    constructor(private readonly prisma: PrismaService) {}

    async listPayouts(sellerId: string, dto: SellerPayoutsQueryDto) {
        const page = dto.page ?? 1;
        const limit = dto.limit ?? 20;
        const skip = (page - 1) * limit;

        const where: any = { sellerId };

        if (dto.status) {
            where.status = dto.status;
        }

        if (dto.search) {
            where.order = {
                orderId: { contains: dto.search, mode: 'insensitive' },
            };
        }

        const orderBy = this.buildOrderBy(dto.sort ?? SellerPayoutSort.NEWEST);

        const [payouts, total] = await Promise.all([
            this.prisma.payout.findMany({
                where,
                orderBy,
                skip,
                take: limit,
                include: {
                    order: {
                        select: {
                            orderId: true,
                            updatedAt: true,
                            items: { select: { quantity: true } },
                        },
                    },
                },
            }),
            this.prisma.payout.count({ where }),
        ]);

        const summary = await this.getSellerSummary(sellerId);

        return {
            summary,
            data: payouts.map((p) => ({
                id: p.id,
                orderId: p.order.orderId,
                deliveredAt: p.order.updatedAt,
                itemCount: p.order.items.reduce((s, i) => s + i.quantity, 0),
                status: p.status,
                totalEarnings: Number(p.netAmount),
                scheduledAt: p.scheduledAt,
                paidAt: p.paidAt,
                onHoldAt: p.onHoldAt,
            })),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        };
    }

    async getPayoutDetail(sellerId: string, payoutId: string) {
        const payout = await this.prisma.payout.findFirst({
            where: { id: payoutId, sellerId },
            include: {
                order: {
                    include: {
                        items: true,
                        purchase: { select: { paymentMethod: true, createdAt: true } },
                    },
                },
                breakdown: true,
                paymentRecord: { select: { reference: true, type: true, recordedAt: true } },
            },
        });

        if (!payout) throw new NotFoundException('Payout not found');

        return {
            id: payout.id,
            orderId: payout.order.orderId,
            status: payout.status,
            itemCount: payout.order.items.length,
            deliveredAt: payout.order.updatedAt,
            totalEarnings: Number(payout.netAmount),
            timeline: {
                orderPlaced:     payout.orderPlacedAt,
                orderDelivered:  payout.order.updatedAt,
                payoutPending:   payout.createdAt,
                payoutScheduled: payout.scheduledAt,
                onHold:          payout.onHoldAt,
                processing:      payout.processingAt,
                paidToSeller:    payout.paidAt,
            },
            paymentReference: payout.paymentRecord?.reference ?? null,
            bankDetails: payout.paidAt
                ? {
                      bankName: payout.bankName,
                      accountHolderName: payout.accountHolderName,
                      accountNumberMasked: this.maskAccount(payout.accountNumber),
                  }
                : null,
            breakdown: payout.breakdown
                ? {
                      orderAmount: Number(payout.breakdown.orderAmount),
                      sections: {
                          sellerDiscount: {
                              total: Number(payout.breakdown.discountsTotal),
                              lines: payout.breakdown.discounts,
                          },
                          commission: {
                              total: Number(payout.breakdown.commissionsTotal),
                              lines: payout.breakdown.commissions,
                          },
                          paymentHandling: {
                              total: Number(payout.breakdown.cardFeeTotal),
                              detail: payout.breakdown.cardFee,
                          },
                          returnRefund: {
                              total: Number(payout.breakdown.returnsTotal),
                              lines: payout.breakdown.returns,
                          },
                          penalties: {
                              total: Number(payout.breakdown.penaltiesTotal),
                              lines: payout.breakdown.penalties,
                          },
                          adjustments: {
                              total: Number(payout.breakdown.adjustmentsTotal),
                              lines: payout.breakdown.adjustments,
                          },
                      },
                      totalEarnings: Number(payout.breakdown.netEarnings),
                      items: payout.breakdown.items,
                  }
                : null,
        };
    }

    private async getSellerSummary(sellerId: string) {
        const statuses = [
            PayoutStatus.PENDING,
            PayoutStatus.SCHEDULED,
            PayoutStatus.PROCESSING,
            PayoutStatus.PAID,
            PayoutStatus.ON_HOLD,
        ];

        const results = await Promise.all(
            statuses.map((s) =>
                this.prisma.payout.aggregate({
                    where: { sellerId, status: s },
                    _sum: { netAmount: true },
                    _count: { id: true },
                }),
            ),
        );

        const [pending, scheduled, processing, paid, onHold] = results.map((r) => ({
            count: r._count.id,
            amount: Number(r._sum.netAmount ?? 0),
        }));

        return { pending, scheduled, processing, paid, onHold };
    }

    private maskAccount(accountNumber: string | null): string | null {
        if (!accountNumber) return null;
        return `**** ${accountNumber.slice(-4)}`;
    }

    private buildOrderBy(sort: SellerPayoutSort) {
        switch (sort) {
            case SellerPayoutSort.HIGHEST_VALUE: return { netAmount: 'desc' as const };
            case SellerPayoutSort.LOWEST_VALUE:  return { netAmount: 'asc' as const };
            case SellerPayoutSort.NEWEST:        return { createdAt: 'desc' as const };
            case SellerPayoutSort.OLDEST:        return { createdAt: 'asc' as const };
        }
    }
}
