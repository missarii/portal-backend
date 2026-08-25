import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { PayoutStatus } from '@prisma/client';
import { PaymentSummaryQueryDto, PaymentSummaryPeriod } from './dto/payment-summary-query.dto';

@Injectable()
export class SellerPaymentSummaryService {
    constructor(private readonly prisma: PrismaService) {}

    async getSummary(sellerId: string, dto: PaymentSummaryQueryDto) {
        const totalPayouts = await this.prisma.payout.count({ where: { sellerId } });

        if (totalPayouts === 0) {
            return { hasData: false };
        }

        const [balance, performance] = await Promise.all([
            this.getBalance(sellerId),
            this.getPerformance(sellerId, dto),
        ]);

        return {
            hasData: true,
            balance,
            nextPayoutDate: this.computeNextPayoutDate(),
            performance,
        };
    }

    private async getBalance(sellerId: string) {
        const groups = await this.prisma.payout.groupBy({
            by: ['status'],
            where: { sellerId, status: { notIn: [PayoutStatus.PAID] } },
            _sum: { netAmount: true },
            _count: { id: true },
        });

        const byStatus = (status: PayoutStatus) => {
            const g = groups.find((x) => x.status === status);
            return {
                amount: Number(g?._sum.netAmount ?? 0),
                orderCount: g?._count.id ?? 0,
            };
        };

        const pending    = byStatus(PayoutStatus.PENDING);
        const scheduled  = byStatus(PayoutStatus.SCHEDULED);
        const processing = byStatus(PayoutStatus.PROCESSING);
        const onHold     = byStatus(PayoutStatus.ON_HOLD);

        const totalAmount = pending.amount + scheduled.amount + processing.amount + onHold.amount;
        const totalCount  = pending.orderCount + scheduled.orderCount + processing.orderCount + onHold.orderCount;

        return {
            total: { amount: totalAmount, orderCount: totalCount },
            breakdown: { pending, scheduled, processing, onHold },
        };
    }

    private async getPerformance(sellerId: string, dto: PaymentSummaryQueryDto) {
        const { from, to } = this.resolveDateRange(dto);

        const agg = await this.prisma.payout.aggregate({
            where: { sellerId, createdAt: { gte: from, lte: to } },
            _sum: {
                grossAmount: true,
                totalCommissions: true,
                cardFeeAmount: true,
                totalDiscounts: true,
                totalReturns: true,
                netAmount: true,
            },
        });

        const round = (n: number) => Math.round(n * 100) / 100;

        return {
            period: dto.period ?? PaymentSummaryPeriod.THIS_MONTH,
            dateRange: {
                from: from.toISOString().split('T')[0],
                to:   to.toISOString().split('T')[0],
            },
            totalSales:      round(Number(agg._sum.grossAmount ?? 0)),
            totalDeductions: round(
                Number(agg._sum.totalCommissions ?? 0) +
                Number(agg._sum.cardFeeAmount    ?? 0) +
                Number(agg._sum.totalDiscounts   ?? 0),
            ),
            totalRefunds: round(Number(agg._sum.totalReturns ?? 0)),
            netRevenue:   round(Number(agg._sum.netAmount    ?? 0)),
        };
    }

    private resolveDateRange(dto: PaymentSummaryQueryDto): { from: Date; to: Date } {
        const now = new Date();
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        const daysAgo = (days: number): Date => {
            const d = new Date(end);
            d.setDate(d.getDate() - days);
            d.setHours(0, 0, 0, 0);
            return d;
        };

        switch (dto.period ?? PaymentSummaryPeriod.THIS_MONTH) {
            case PaymentSummaryPeriod.LAST_7_DAYS:
                return { from: daysAgo(7), to: end };

            case PaymentSummaryPeriod.THIS_MONTH:
                return {
                    from: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
                    to:   end,
                };

            case PaymentSummaryPeriod.LAST_30_DAYS:
                return { from: daysAgo(30), to: end };

            case PaymentSummaryPeriod.LAST_90_DAYS:
                return { from: daysAgo(90), to: end };

            case PaymentSummaryPeriod.LAST_YEAR:
                return { from: daysAgo(365), to: end };

            case PaymentSummaryPeriod.LIFETIME:
                return { from: new Date(0), to: end };

            case PaymentSummaryPeriod.CUSTOM: {
                if (!dto.from || !dto.to) {
                    throw new BadRequestException('from and to are required for custom period');
                }
                return {
                    from: new Date(dto.from + 'T00:00:00'),
                    to:   new Date(dto.to   + 'T23:59:59'),
                };
            }

            default:
                return {
                    from: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
                    to:   end,
                };
        }
    }

    private computeNextPayoutDate(): string {
        const today = new Date();
        const day = today.getDay(); // 0=Sun … 4=Thu … 6=Sat
        const daysToAdd = day === 4 ? 7 : (4 - day + 7) % 7;
        const next = new Date(today);
        next.setDate(today.getDate() + daysToAdd);
        return next.toISOString().split('T')[0];
    }
}
