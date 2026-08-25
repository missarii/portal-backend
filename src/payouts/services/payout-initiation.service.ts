import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PayoutCalculatorService } from './payout-calculator.service';
import { PayoutStatus } from '@prisma/client';

export const PAYOUT_SCHEDULING_QUEUE = 'payout-scheduling';

export interface PayoutScheduleJobData {
    payoutId: string;
}

@Injectable()
export class PayoutInitiationService {
    private readonly logger = new Logger(PayoutInitiationService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly calculator: PayoutCalculatorService,
        private readonly config: ConfigService,
        @InjectQueue(PAYOUT_SCHEDULING_QUEUE) private readonly queue: Queue<PayoutScheduleJobData>,
    ) {}

    async initiatePayout(orderId: string): Promise<void> {
        const existing = await this.prisma.payout.findUnique({ where: { orderId } });
        if (existing) {
            this.logger.warn(`Payout already exists for order ${orderId} — skipping`);
            return;
        }

        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { purchase: { select: { createdAt: true, paymentStatus: true } } },
        });

        if (!order) {
            this.logger.error(`Order ${orderId} not found during payout initiation`);
            return;
        }

        try {
            const calc = await this.calculator.calculate(orderId);

            const bankDetails = await this.prisma.bankDetails.findUnique({
                where: { sellerId: order.sellerId },
                include: { bank: { select: { name: true } }, branch: { select: { name: true } } },
            });

            const payout = await this.prisma.$transaction(async (tx) => {
                const created = await tx.payout.create({
                    data: {
                        orderId,
                        sellerId: order.sellerId,
                        grossAmount: calc.grossAmount,
                        totalDiscounts: calc.totalDiscounts,
                        totalCommissions: calc.totalCommissions,
                        cardFeeAmount: calc.cardFeeAmount,
                        totalReturns: calc.totalReturns,
                        totalPenalties: calc.totalPenalties,
                        totalAdjustments: calc.totalAdjustments,
                        netAmount: calc.netAmount,
                        platformProfit: calc.platformProfit,
                        status: PayoutStatus.PENDING,
                        orderPlacedAt: order.purchase.createdAt,
                        bankName: bankDetails?.bank?.name ?? null,
                        branchName: bankDetails?.branch?.name ?? null,
                        accountHolderName: bankDetails?.accountHolderName ?? null,
                        accountNumber: bankDetails?.accountNumber ?? null,
                    },
                });

                await tx.payoutBreakdown.create({
                    data: {
                        payoutId: created.id,
                        orderAmount: calc.breakdown.orderAmount,
                        discountsTotal: calc.breakdown.discountsTotal,
                        commissionsTotal: calc.breakdown.commissionsTotal,
                        cardFeeTotal: calc.breakdown.cardFeeTotal,
                        returnsTotal: calc.breakdown.returnsTotal,
                        penaltiesTotal: calc.breakdown.penaltiesTotal,
                        adjustmentsTotal: calc.breakdown.adjustmentsTotal,
                        netEarnings: calc.breakdown.netEarnings,
                        items: calc.breakdown.items,
                        discounts: calc.breakdown.discounts,
                        commissions: calc.breakdown.commissions,
                        cardFee: calc.breakdown.cardFee ?? undefined,
                        returns: calc.breakdown.returns,
                        penalties: calc.breakdown.penalties,
                        adjustments: calc.breakdown.adjustments,
                    },
                });

                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: created.id,
                        fromStatus: null,
                        toStatus: PayoutStatus.PENDING,
                        changedBy: 'SYSTEM',
                        reason: 'Order delivered',
                    },
                });

                return created;
            });

            const holdDays = parseInt(
                this.config.get<string>('PAYOUT_HOLD_DAYS') ?? '5',
                10,
            );
            const delayMs = holdDays * 24 * 60 * 60 * 1000;

            await this.queue.add(
                'schedule-payout',
                { payoutId: payout.id },
                {
                    delay: delayMs,
                    jobId: `payout-schedule-${payout.id}`,
                    attempts: 3,
                    backoff: { type: 'exponential', delay: 60_000 },
                    removeOnComplete: true,
                    removeOnFail: false,
                },
            );

            this.logger.log(
                `Payout initiated for order ${orderId} — scheduled in ${holdDays} days`,
            );
        } catch (err) {
            this.logger.error(`Payout initiation failed for order ${orderId}`, err);
        }
    }
}
