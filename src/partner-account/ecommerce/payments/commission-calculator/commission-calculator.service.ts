import {
    Injectable,
    NotFoundException,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CommissionCalculatorDto, PaymentMethod } from './dto/commission-calculator.dto';

export interface BreakdownLine {
    label: string;
    amount: number;
    type: 'CREDIT' | 'DEBIT';
}

@Injectable()
export class CommissionCalculatorService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    async calculate(dto: CommissionCalculatorDto) {
        const { categoryId, price, paymentMethod } = dto;

        // Validate category exists and is L3
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
            select: {
                id: true,
                name: true,
                level: true,
                isActive: true,
                commissionRate: { select: { rate: true } },
                parent: {
                    select: {
                        name: true,
                        parent: { select: { name: true } },
                    },
                },
            },
        });

        if (!category || !category.isActive) {
            throw new NotFoundException('Category not found');
        }

        if (category.level !== 3) {
            throw new UnprocessableEntityException(
                'Commission calculator requires an L3 (leaf) category',
            );
        }

        if (!category.commissionRate) {
            throw new UnprocessableEntityException(
                'No commission rate configured for this category',
            );
        }

        const commissionRate = Number(category.commissionRate.rate);
        const cardFeeRate = this.getCardFeeRate();
        const isCard = paymentMethod === PaymentMethod.CARD;

        // Precise arithmetic rounded to 2 decimal places
        const round = (n: number) => Math.round(n * 100) / 100;

        const commissionAmount = round((price * commissionRate) / 100);
        const cardFeeAmount = isCard ? round((price * cardFeeRate) / 100) : 0;
        const totalDeductions = round(commissionAmount + cardFeeAmount);
        const netEarnings = round(price - totalDeductions);
        const percentageEarned = round((netEarnings / price) * 100);

        // Build breakdown lines — order matches UI top-to-bottom
        const breakdown: BreakdownLine[] = [
            {
                label: 'Selling Price',
                amount: price,
                type: 'CREDIT',
            },
            {
                label: `Commission (${commissionRate}%)`,
                amount: commissionAmount,
                type: 'DEBIT',
            },
        ];

        if (isCard) {
            breakdown.push({
                label: `Local Card Payment Fee (${cardFeeRate}%)`,
                amount: cardFeeAmount,
                type: 'DEBIT',
            });
        }

        return {
            input: {
                categoryId: category.id,
                categoryBreadcrumb: this.buildBreadcrumb(category),
                price,
                paymentMethod,
            },
            commissionRate,
            ...(isCard && { cardFeeRate }),
            breakdown,
            totalDeductions,
            netEarnings,
            percentageEarned,
        };
    }

    private getCardFeeRate(): number {
        const raw = this.config.get<string>('CARD_PAYMENT_FEE_RATE');
        const parsed = raw ? parseFloat(raw) : NaN;

        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
            throw new Error(
                'CARD_PAYMENT_FEE_RATE env variable is missing or invalid. ' +
                'Set it to a decimal percentage e.g. 2.5',
            );
        }

        return parsed;
    }

    private buildBreadcrumb(category: {
        name: string;
        parent?: { name: string; parent?: { name: string } | null } | null;
    }): string {
        const parts: string[] = [];
        if (category.parent?.parent?.name) parts.push(category.parent.parent.name);
        if (category.parent?.name) parts.push(category.parent.name);
        parts.push(category.name);
        return parts.join(' > ');
    }
}
