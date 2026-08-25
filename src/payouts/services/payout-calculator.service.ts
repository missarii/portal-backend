import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface PayoutCalculationResult {
    grossAmount: number;
    totalDiscounts: number;
    totalCommissions: number;
    cardFeeAmount: number;
    totalReturns: number;
    totalPenalties: number;
    totalAdjustments: number;
    netAmount: number;
    platformProfit: number;

    breakdown: {
        orderAmount: number;
        discountsTotal: number;
        commissionsTotal: number;
        cardFeeTotal: number;
        returnsTotal: number;
        penaltiesTotal: number;
        adjustmentsTotal: number;
        netEarnings: number;
        items: object[];
        discounts: object[];
        commissions: object[];
        cardFee: object | null;
        returns: object[];
        penalties: object[];
        adjustments: object[];
    };
}

@Injectable()
export class PayoutCalculatorService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    async calculate(orderId: string): Promise<PayoutCalculationResult> {
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                purchase: { select: { paymentMethod: true, createdAt: true } },
                koombiyoOrder: { select: { weight: true, delCharge: true } },
            },
        });

        if (!order) throw new Error(`Order ${orderId} not found`);

        const round = (n: number) => Math.round(n * 100) / 100;

        const deliveredItems = await this.prisma.orderItem.findMany({
            where: { orderId, status: { not: 'CANCELLED' as any } },
        });

        const itemLines = deliveredItems.map((item) => ({
            productName: item.productName,
            variant: item.variantName ?? null,
            qty: item.quantity,
            unitPrice: Number(item.unitPrice),
            subtotal: Number(item.subtotal),
            isFree: Number(item.unitPrice) === 0,
        }));

        const orderAmount = round(
            itemLines.reduce((sum, i) => sum + i.subtotal, 0),
        );

        const discountLines: object[] = [];
        const discountsTotal = 0;

        const commissionLines: { categoryName: string; rate: number; amount: number }[] = [];

        // Use categoryLevel3Id snapshotted on each OrderItem at order time.
        // Avoids relying on OrderItem.productId which stores the formatted display ID
        // (e.g. "PR-LK-EC-XXXXXX"), not the Product.id cuid.
        const catIds = [...new Set(
            deliveredItems.map((i) => i.categoryLevel3Id).filter((id): id is string => !!id),
        )];

        const categories = await this.prisma.category.findMany({
            where: { id: { in: catIds } },
            select: { id: true, name: true, commissionRate: { select: { rate: true } } },
        });

        const catLookup = new Map(categories.map((c) => [c.id, c]));
        const categoryMap = new Map<string, { name: string; rate: number; subtotal: number }>();

        for (const item of deliveredItems) {
            const catId = item.categoryLevel3Id;
            if (!catId) continue;

            const cat = catLookup.get(catId);
            const catName = cat?.name ?? 'Unknown';
            const rate = cat?.commissionRate ? Number(cat.commissionRate.rate) : 0;

            const existing = categoryMap.get(catId);
            if (existing) {
                existing.subtotal = round(existing.subtotal + Number(item.subtotal));
            } else {
                categoryMap.set(catId, { name: catName, rate, subtotal: Number(item.subtotal) });
            }
        }

        let totalCommissions = 0;
        for (const [, cat] of categoryMap) {
            const commissionAmount = round((cat.subtotal * cat.rate) / 100);
            totalCommissions = round(totalCommissions + commissionAmount);
            commissionLines.push({
                categoryName: cat.name,
                rate: cat.rate,
                amount: commissionAmount,
            });
        }

        const isCard = (order as any).purchase?.paymentMethod === PaymentMethod.CARD;
        const cardFeeRate = isCard
            ? parseFloat(this.config.get<string>('CARD_PAYMENT_FEE_RATE') ?? '0')
            : 0;
        const cardFeeAmount = isCard ? round((orderAmount * cardFeeRate) / 100) : 0;
        const cardFeeLine = isCard ? { rate: cardFeeRate, amount: cardFeeAmount } : null;

        const returnLines: object[] = [];
        const penaltyLines: object[] = [];
        const totalReturns = 0;
        const totalPenalties = 0;

        // Delivery weight-discrepancy adjustment.
        // Koombiyo charges the platform based on the actual scanned package weight.
        // The buyer was quoted a delivery fee (Order.shippingFee) derived from the
        // seller-declared package weight at listing time. If the seller under-declared
        // the weight, Koombiyo's actual charge exceeds the quoted fee and the platform
        // absorbs the shortfall — so we deduct that shortfall from the seller as an
        // adjustment. If the actual charge is equal or lower (seller over-declared),
        // the platform keeps the surplus as delivery margin and the seller is NOT
        // affected — no adjustment line is created.
        const adjustmentLines: object[] = [];
        let totalAdjustments = 0;

        const quotedShippingFee = Number((order as any).shippingFee ?? 0);
        const koombiyo = (order as any).koombiyoOrder;
        const actualDelCharge =
            koombiyo?.delCharge != null ? Number(koombiyo.delCharge) : null;

        if (actualDelCharge != null && actualDelCharge > quotedShippingFee) {
            const shortfall = round(actualDelCharge - quotedShippingFee);
            if (shortfall > 0) {
                totalAdjustments = shortfall;
                adjustmentLines.push({
                    type: 'WEIGHT_DISCREPANCY',
                    label: 'Delivery weight adjustment',
                    actualWeightKg: koombiyo?.weight != null ? Number(koombiyo.weight) : null,
                    quotedDeliveryFee: quotedShippingFee,
                    actualDeliveryCharge: actualDelCharge,
                    amount: shortfall,
                });
            }
        }

        const netAmount = round(
            orderAmount -
                discountsTotal -
                totalCommissions -
                cardFeeAmount -
                totalReturns -
                totalPenalties -
                totalAdjustments,
        );

        const platformProfit = totalCommissions;

        return {
            grossAmount: orderAmount,
            totalDiscounts: discountsTotal,
            totalCommissions,
            cardFeeAmount,
            totalReturns,
            totalPenalties,
            totalAdjustments,
            netAmount,
            platformProfit,
            breakdown: {
                orderAmount,
                discountsTotal,
                commissionsTotal: totalCommissions,
                cardFeeTotal: cardFeeAmount,
                returnsTotal: totalReturns,
                penaltiesTotal: totalPenalties,
                adjustmentsTotal: totalAdjustments,
                netEarnings: netAmount,
                items: itemLines,
                discounts: discountLines,
                commissions: commissionLines,
                cardFee: cardFeeLine,
                returns: returnLines,
                penalties: penaltyLines,
                adjustments: adjustmentLines,
            },
        };
    }
}
