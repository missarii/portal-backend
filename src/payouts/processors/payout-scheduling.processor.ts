import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { PayoutCalculatorService } from '../services/payout-calculator.service';
import { PAYOUT_SCHEDULING_QUEUE, PayoutScheduleJobData } from '../services/payout-initiation.service';
import { PayoutStatus } from '@prisma/client';

@Processor(PAYOUT_SCHEDULING_QUEUE)
export class PayoutSchedulingProcessor extends WorkerHost {
    private readonly logger = new Logger(PayoutSchedulingProcessor.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly calculator: PayoutCalculatorService,
    ) {
        super();
    }

    async process(job: Job<PayoutScheduleJobData>): Promise<void> {
        const { payoutId } = job.data;

        const payout = await this.prisma.payout.findUnique({ where: { id: payoutId } });

        if (!payout) {
            this.logger.warn(`Payout ${payoutId} not found — skipping scheduling job`);
            return;
        }

        if (payout.status !== PayoutStatus.PENDING) {
            this.logger.log(
                `Payout ${payoutId} is already ${payout.status} — skipping auto-schedule`,
            );
            return;
        }

        try {
            const calc = await this.calculator.calculate(payout.orderId);
            const now = new Date();

            await this.prisma.$transaction(async (tx) => {
                await tx.payout.update({
                    where: { id: payoutId },
                    data: {
                        status: PayoutStatus.SCHEDULED,
                        scheduledAt: now,
                        grossAmount: calc.grossAmount,
                        totalDiscounts: calc.totalDiscounts,
                        totalCommissions: calc.totalCommissions,
                        cardFeeAmount: calc.cardFeeAmount,
                        totalReturns: calc.totalReturns,
                        totalPenalties: calc.totalPenalties,
                        totalAdjustments: calc.totalAdjustments,
                        netAmount: calc.netAmount,
                        platformProfit: calc.platformProfit,
                    },
                });

                await tx.payoutBreakdown.update({
                    where: { payoutId },
                    data: {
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
                        payoutId,
                        fromStatus: PayoutStatus.PENDING,
                        toStatus: PayoutStatus.SCHEDULED,
                        changedBy: 'SYSTEM',
                        reason: `Auto-scheduled after hold period`,
                    },
                });
            });

            this.logger.log(`Payout ${payoutId} advanced to SCHEDULED`);
        } catch (err) {
            this.logger.error(`Failed to schedule payout ${payoutId}`, err);
            throw err;
        }
    }
}
