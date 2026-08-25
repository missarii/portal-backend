import {
    Injectable,
    NotFoundException,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { PayoutStatus, PaymentRecordType } from '@prisma/client';
import { ListPayoutsDto, PayoutSortBy, PayoutPeriod } from '../dto/list-payouts.dto';
import { BulkProcessDto, BulkHoldDto, ProcessHeldDto, RescheduleDto, RequeueDto, SetStatusDto } from '../dto/bulk-action.dto';
import { ListPaymentRecordsDto } from '../dto/list-payments.dto';
import { S3Service } from '../../../common/services/s3.service';

const PAYOUT_SELECT = {
    id: true,
    orderId: true,
    sellerId: true,
    grossAmount: true,
    totalDiscounts: true,
    totalCommissions: true,
    cardFeeAmount: true,
    netAmount: true,
    platformProfit: true,
    status: true,
    orderPlacedAt: true,
    paymentConfirmedAt: true,
    scheduledAt: true,
    processingAt: true,
    paidAt: true,
    onHoldAt: true,
    onHoldReason: true,
    bankName: true,
    branchName: true,
    accountHolderName: true,
    accountNumber: true,
    paymentRecordId: true,
    createdAt: true,
    updatedAt: true,
    order: {
        select: {
            orderId: true,
            subtotal: true,
            shippingFee: true,
            items: { select: { quantity: true } },
            purchase: { select: { paymentMethod: true, paymentStatus: true } },
        },
    },
    seller: {
        select: {
            store: { select: { storeName: true } },
        },
    },
};

@Injectable()
export class CpPayoutsService {
    private readonly logger = new Logger(CpPayoutsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly s3: S3Service,
    ) {}

    async getSummary() {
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
                    where: { status: s },
                    _sum: { netAmount: true },
                    _count: { id: true },
                }),
            ),
        );

        const [pending, scheduled, processing, paid, onHold] = results.map((r, i) => ({
            status: statuses[i],
            count: r._count.id,
            amount: Number(r._sum.netAmount ?? 0),
        }));

        return {
            pending: { count: pending.count, amount: pending.amount, label: `${pending.count} awaiting schedule` },
            scheduled: { count: scheduled.count, amount: scheduled.amount, label: `${scheduled.count} ready to process` },
            processing: { count: processing.count, amount: processing.amount, label: `${processing.count} in progress` },
            paid: { count: paid.count, amount: paid.amount },
            onHold: { count: onHold.count, amount: onHold.amount, label: `${onHold.count} under review` },
        };
    }

    async listPayouts(dto: ListPayoutsDto) {
        if (dto.groupBy === 'seller') {
            return this.listPayoutsGroupedBySeller(dto);
        }

        const page = dto.page ?? 1;
        const limit = dto.limit ?? 20;
        const skip = (page - 1) * limit;

        const where = this.buildPayoutWhere(dto);
        const orderBy = this.buildOrderBy(dto.sort ?? PayoutSortBy.HIGHEST_VALUE);

        const [payouts, total] = await Promise.all([
            this.prisma.payout.findMany({ where, orderBy, skip, take: limit, select: PAYOUT_SELECT }),
            this.prisma.payout.count({ where }),
        ]);

        return {
            grouped: false,
            data: payouts.map(this.formatListItem),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        };
    }

    private async listPayoutsGroupedBySeller(dto: ListPayoutsDto) {
        const page = dto.page ?? 1;
        const limit = dto.limit ?? 20;
        const skip = (page - 1) * limit;

        const where = this.buildPayoutWhere(dto);

        const grouped = await this.prisma.payout.groupBy({
            by: ['sellerId'],
            where,
            _sum: { netAmount: true, platformProfit: true },
            _count: { id: true },
        });

        const sortDesc = (dto.sort ?? PayoutSortBy.HIGHEST_VALUE) !== PayoutSortBy.LOWEST_VALUE;
        grouped.sort((a, b) => {
            const av = Number(a._sum.netAmount ?? 0);
            const bv = Number(b._sum.netAmount ?? 0);
            return sortDesc ? bv - av : av - bv;
        });

        const total = grouped.length;
        const pageGroups = grouped.slice(skip, skip + limit);

        const sellerIds = pageGroups.map((g) => g.sellerId);
        const sellers = await this.prisma.sellerAccount.findMany({
            where: { id: { in: sellerIds } },
            select: { id: true, store: { select: { storeName: true } } },
        });
        const storeNameById = new Map(sellers.map((s) => [s.id, s.store?.storeName ?? null]));

        const payoutsForItems = await this.prisma.payout.findMany({
            where: { sellerId: { in: sellerIds }, ...where },
            select: { sellerId: true, order: { select: { items: { select: { quantity: true } } } } },
        });
        const itemsBySeller = new Map<string, number>();
        for (const p of payoutsForItems) {
            const qty = p.order.items.reduce((s: number, i: any) => s + i.quantity, 0);
            itemsBySeller.set(p.sellerId, (itemsBySeller.get(p.sellerId) ?? 0) + qty);
        }

        return {
            grouped: true,
            data: pageGroups.map((g) => ({
                sellerId: g.sellerId,
                storeName: storeNameById.get(g.sellerId) ?? null,
                orderCount: g._count.id,
                totalItems: itemsBySeller.get(g.sellerId) ?? 0,
                totalEarnings: Number(g._sum.netAmount ?? 0),
                totalPlatformProfit: Number(g._sum.platformProfit ?? 0),
            })),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        };
    }

    private buildPayoutWhere(dto: ListPayoutsDto): any {
        const where: any = {};

        if (dto.status) where.status = dto.status;
        if (dto.sellerId) where.sellerId = dto.sellerId;

        if (dto.search) {
            where.OR = [
                { order: { orderId: { contains: dto.search, mode: 'insensitive' } } },
                { seller: { store: { storeName: { contains: dto.search, mode: 'insensitive' } } } },
            ];
        }

        // Date filter runs on updatedAt (last activity) — consistent with the `date`
        // shown in the list/export and the NEWEST/OLDEST sort.
        const range = this.resolveDateRange(dto);
        if (range) {
            where.updatedAt = {};
            if (range.from) where.updatedAt.gte = range.from;
            if (range.to) where.updatedAt.lte = range.to;
        }

        return where;
    }

    /**
     * Resolves the effective date filter. A named `period` preset takes precedence:
     * `lifetime` → no filter (null); `custom` → falls back to dateFrom/dateTo; any other
     * preset → a computed [from, to] window. When no `period` is given, raw
     * dateFrom/dateTo are used (backward compatible).
     */
    private resolveDateRange(dto: ListPayoutsDto): { from?: Date; to?: Date } | null {
        const now = new Date();
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
        const daysAgo = (days: number): Date => {
            const d = new Date(end);
            d.setDate(d.getDate() - days);
            d.setHours(0, 0, 0, 0);
            return d;
        };

        switch (dto.period) {
            case PayoutPeriod.LAST_7_DAYS:  return { from: daysAgo(7), to: end };
            case PayoutPeriod.THIS_MONTH:   return { from: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0), to: end };
            case PayoutPeriod.LAST_30_DAYS: return { from: daysAgo(30), to: end };
            case PayoutPeriod.LAST_90_DAYS: return { from: daysAgo(90), to: end };
            case PayoutPeriod.LAST_YEAR:    return { from: daysAgo(365), to: end };
            case PayoutPeriod.LIFETIME:     return null;
            case PayoutPeriod.CUSTOM:
            default: {
                if (!dto.dateFrom && !dto.dateTo) return null;
                // dateTo is inclusive to the end of that day, so `dateTo=2026-08-07`
                // captures everything updated during Aug 7 (not just up to 00:00:00).
                return {
                    from: dto.dateFrom ? new Date(dto.dateFrom + 'T00:00:00') : undefined,
                    to: dto.dateTo ? new Date(dto.dateTo + 'T23:59:59.999') : undefined,
                };
            }
        }
    }

    async exportPayoutsCsv(dto: ListPayoutsDto): Promise<string> {
        const where = this.buildPayoutWhere(dto);
        const orderBy = this.buildOrderBy(dto.sort ?? PayoutSortBy.HIGHEST_VALUE);

        const payouts = await this.prisma.payout.findMany({
            where,
            orderBy,
            select: PAYOUT_SELECT,
            take: 10000,
        });

        const header = [
            'Tracking No',
            'Seller Name',
            'Items',
            'Date',
            'Status',
            'Total Earnings',
            'Platform Profit',
        ];

        const escape = (v: string | number) => {
            const s = String(v ?? '');
            return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };

        const rows = payouts.map((p: any) => [
            p.order.orderId,
            p.seller.store?.storeName ?? '',
            p.order.items.reduce((s: number, i: any) => s + i.quantity, 0),
            p.updatedAt.toISOString(),
            p.status,
            Number(p.netAmount).toFixed(2),
            Number(p.platformProfit).toFixed(2),
        ].map(escape).join(','));

        return [header.join(','), ...rows].join('\n');
    }

    async getPayoutDetail(payoutId: string) {
        const payout: any = await this.prisma.payout.findUnique({
            where: { id: payoutId },
            include: {
                order: {
                    include: {
                        items: true,
                        purchase: { select: { paymentMethod: true, paymentStatus: true, createdAt: true } },
                    },
                },
                seller: {
                    include: {
                        store: { select: { storeName: true, logo: true } },
                        bankDetails: {
                            include: {
                                bank: { select: { name: true } },
                                branch: { select: { name: true } },
                            },
                        },
                    },
                },
                breakdown: true,
                statusLogs: { orderBy: { createdAt: 'asc' } },
                paymentRecord: true,
            },
        });

        if (!payout) throw new NotFoundException('Payout not found');

        return {
            id: payout.id,
            orderId: payout.order.orderId,
            status: payout.status,
            itemCount: payout.order.items.length,
            deliveredAt: payout.order.updatedAt,
            netEarnings: Number(payout.netAmount),
            netPlatformProfit: Number(payout.platformProfit),
            amounts: {
                gross: Number(payout.grossAmount),
                discounts: Number(payout.totalDiscounts),
                commissions: Number(payout.totalCommissions),
                cardFee: Number(payout.cardFeeAmount),
                returns: Number(payout.totalReturns),
                penalties: Number(payout.totalPenalties),
                adjustments: Number(payout.totalAdjustments),
                net: Number(payout.netAmount),
            },
            platformProfit: {
                commissionEarned: Number(payout.platformProfit),
                paymentHandlingFeeExcluded: Number(payout.cardFeeAmount),
                netPlatformProfit: Number(payout.platformProfit),
            },
            breakdown: payout.breakdown
                ? {
                      orderAmount: Number(payout.breakdown.orderAmount),
                      discountsTotal: Number(payout.breakdown.discountsTotal),
                      commissionsTotal: Number(payout.breakdown.commissionsTotal),
                      cardFeeTotal: Number(payout.breakdown.cardFeeTotal),
                      returnsTotal: Number(payout.breakdown.returnsTotal),
                      penaltiesTotal: Number(payout.breakdown.penaltiesTotal),
                      adjustmentsTotal: Number(payout.breakdown.adjustmentsTotal),
                      netEarnings: Number(payout.breakdown.netEarnings),
                      items: payout.breakdown.items,
                      discounts: payout.breakdown.discounts,
                      commissions: payout.breakdown.commissions,
                      cardFee: payout.breakdown.cardFee,
                      returns: payout.breakdown.returns,
                      penalties: payout.breakdown.penalties,
                      adjustments: payout.breakdown.adjustments,
                  }
                : null,
            timeline: {
                orderPlaced:     payout.orderPlacedAt,
                orderDelivered:  payout.createdAt,
                payoutPending:   payout.createdAt,
                payoutScheduled: payout.scheduledAt,
                onHold:          payout.onHoldAt,
                processing:      payout.processingAt,
                paidToSeller:    payout.paidAt,
            },
            seller: {
                id: payout.seller.id,
                sellerId: payout.seller.partnerId,
                storeName: payout.seller.store?.storeName ?? null,
                logoUrl: payout.seller.store?.logo ?? null,
                bankName: payout.bankName ?? payout.seller.bankDetails?.bank?.name ?? null,
                branchName: payout.branchName ?? payout.seller.bankDetails?.branch?.name ?? null,
                accountHolderName: payout.accountHolderName ?? payout.seller.bankDetails?.accountHolderName ?? null,
                accountNumberMasked: this.maskAccount(
                    payout.accountNumber ?? payout.seller.bankDetails?.accountNumber ?? null,
                ),
            },
            statusLogs: payout.statusLogs,
            paymentRecord: payout.paymentRecord
                ? {
                      reference: payout.paymentRecord.reference,
                      type: payout.paymentRecord.type,
                      recordedAt: payout.paymentRecord.recordedAt,
                      documentUrl: await this.s3.getSignedUrl(payout.paymentRecord.documentUrl),
                      documentName: payout.paymentRecord.documentName,
                  }
                : null,
        };
    }

    async bulkProcess(dto: BulkProcessDto, operatorId: string) {
        const payouts = await this.prisma.payout.findMany({
            where: { id: { in: dto.payoutIds }, status: PayoutStatus.SCHEDULED },
            include: {
                seller: { select: { bankDetails: { include: { bank: true, branch: true } } } },
            },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No SCHEDULED payouts found in the provided IDs');
        }

        const now = new Date();

        await this.prisma.$transaction(async (tx) => {
            for (const payout of payouts) {
                const bd = payout.seller.bankDetails;
                await tx.payout.update({
                    where: { id: payout.id },
                    data: {
                        status: PayoutStatus.PROCESSING,
                        processingAt: now,
                        bankName: bd?.bank?.name ?? payout.bankName,
                        branchName: bd?.branch?.name ?? payout.branchName,
                        accountHolderName: bd?.accountHolderName ?? payout.accountHolderName,
                        accountNumber: bd?.accountNumber ?? payout.accountNumber,
                        processedByUserId: operatorId,
                    },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: PayoutStatus.SCHEDULED,
                        toStatus: PayoutStatus.PROCESSING,
                        changedBy: operatorId,
                    },
                });
            }
        });

        return {
            processed: payouts.length,
            skipped: dto.payoutIds.length - payouts.length,
            message: 'Payout status updated to Processing',
        };
    }

    async processHeld(dto: ProcessHeldDto, operatorId: string) {
        const payouts = await this.prisma.payout.findMany({
            where: { id: { in: dto.payoutIds }, status: PayoutStatus.ON_HOLD },
            include: {
                seller: { select: { bankDetails: { include: { bank: true, branch: true } } } },
            },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No ON_HOLD payouts found in the provided IDs');
        }

        const now = new Date();

        await this.prisma.$transaction(async (tx) => {
            for (const payout of payouts) {
                const bd = payout.seller.bankDetails;
                await tx.payout.update({
                    where: { id: payout.id },
                    data: {
                        status: PayoutStatus.PROCESSING,
                        processingAt: now,
                        onHoldReason: null,
                        bankName: bd?.bank?.name ?? payout.bankName,
                        branchName: bd?.branch?.name ?? payout.branchName,
                        accountHolderName: bd?.accountHolderName ?? payout.accountHolderName,
                        accountNumber: bd?.accountNumber ?? payout.accountNumber,
                        processedByUserId: operatorId,
                    },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: PayoutStatus.ON_HOLD,
                        toStatus: PayoutStatus.PROCESSING,
                        changedBy: operatorId,
                        reason: dto.reason ?? 'Processed directly from ON_HOLD',
                    },
                });
            }
        });

        return {
            processed: payouts.length,
            skipped: dto.payoutIds.length - payouts.length,
            message: 'Payout status updated to Processing',
        };
    }

    async reschedule(dto: RescheduleDto, operatorId: string) {
        const payouts = await this.prisma.payout.findMany({
            where: { id: { in: dto.payoutIds }, status: PayoutStatus.PROCESSING },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No PROCESSING payouts found in the provided IDs');
        }

        const now = new Date();

        await this.prisma.$transaction(async (tx) => {
            for (const payout of payouts) {
                await tx.payout.update({
                    where: { id: payout.id },
                    data: {
                        status: PayoutStatus.SCHEDULED,
                        scheduledAt: now,
                        processingAt: null,
                        processedByUserId: null,
                    },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: PayoutStatus.PROCESSING,
                        toStatus: PayoutStatus.SCHEDULED,
                        changedBy: operatorId,
                        reason: dto.reason,
                    },
                });
            }
        });

        return {
            updated: payouts.length,
            skipped: dto.payoutIds.length - payouts.length,
            message: 'Payout scheduled successfully',
        };
    }

    async bulkHold(dto: BulkHoldDto, operatorId: string) {
        const payouts = await this.prisma.payout.findMany({
            where: {
                id: { in: dto.payoutIds },
                status: { in: [PayoutStatus.SCHEDULED, PayoutStatus.PROCESSING] },
            },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No eligible payouts (SCHEDULED or PROCESSING) found');
        }

        const now = new Date();

        await this.prisma.$transaction(async (tx) => {
            for (const payout of payouts) {
                await tx.payout.update({
                    where: { id: payout.id },
                    data: {
                        status: PayoutStatus.ON_HOLD,
                        onHoldAt: now,
                        onHoldReason: dto.reason,
                    },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: payout.status,
                        toStatus: PayoutStatus.ON_HOLD,
                        changedBy: operatorId,
                        reason: dto.reason,
                    },
                });
            }
        });

        return { updated: payouts.length, message: 'Payout status updated to On Hold' };
    }

    async requeue(dto: RequeueDto, operatorId: string) {
        const payouts = await this.prisma.payout.findMany({
            where: { id: { in: dto.payoutIds }, status: PayoutStatus.ON_HOLD },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No ON_HOLD payouts found in the provided IDs');
        }

        const now = new Date();

        await this.prisma.$transaction(async (tx) => {
            for (const payout of payouts) {
                await tx.payout.update({
                    where: { id: payout.id },
                    data: {
                        status: PayoutStatus.SCHEDULED,
                        scheduledAt: now,
                        onHoldReason: null,
                    },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: PayoutStatus.ON_HOLD,
                        toStatus: PayoutStatus.SCHEDULED,
                        changedBy: operatorId,
                        reason: dto.reason ?? 'Re-queued after investigation',
                    },
                });
            }
        });

        return { updated: payouts.length, message: 'Payout scheduled successfully' };
    }

    async setStatus(payoutId: string, dto: SetStatusDto, operatorId: string) {
        const payout = await this.prisma.payout.findUnique({ where: { id: payoutId } });
        if (!payout) throw new NotFoundException('Payout not found');

        const validStatuses = Object.values(PayoutStatus) as string[];
        if (!validStatuses.includes(dto.status)) {
            throw new BadRequestException(`Invalid status: ${dto.status}`);
        }

        const toStatus = dto.status as PayoutStatus;
        const now = new Date();

        const timestamps: Record<string, Date | null> = {};
        if (toStatus === PayoutStatus.SCHEDULED) timestamps.scheduledAt = now;
        if (toStatus === PayoutStatus.PROCESSING) timestamps.processingAt = now;
        if (toStatus === PayoutStatus.PAID) timestamps.paidAt = now;
        if (toStatus === PayoutStatus.ON_HOLD) { timestamps.onHoldAt = now; }

        await this.prisma.$transaction(async (tx) => {
            await tx.payout.update({
                where: { id: payoutId },
                data: { status: toStatus, ...timestamps },
            });
            await tx.payoutStatusLog.create({
                data: {
                    payoutId,
                    fromStatus: payout.status,
                    toStatus,
                    changedBy: operatorId,
                    reason: dto.reason ?? 'Manual status override',
                },
            });
        });

        return { payoutId, previousStatus: payout.status, newStatus: toStatus };
    }

    async recordPayment(
        payoutIds: string[],
        file: Express.Multer.File,
        operatorId: string,
    ) {
        const ids = [...new Set(payoutIds)];

        const payouts = await this.prisma.payout.findMany({
            where: { id: { in: ids }, status: PayoutStatus.PROCESSING },
            include: {
                seller: { select: { store: { select: { storeName: true } } } },
                order: { select: { orderId: true } },
            },
        });

        if (payouts.length === 0) {
            throw new BadRequestException('No PROCESSING payouts found in the provided IDs');
        }

        const sellerIds = [...new Set(payouts.map((p) => p.sellerId))];
        const type = this.derivePayoutType(sellerIds.length, payouts.length);
        const totalAmount = payouts.reduce((sum, p) => sum + Number(p.netAmount), 0);
        const reference = await this.generatePaymentReference();
        const now = new Date();

        const documentUrl = await this.s3.uploadPaymentProof(file, reference);
        const documentName = file.originalname;
        const documentSize = file.size;

        const record = await this.prisma.$transaction(async (tx) => {
            const created = await tx.paymentRecord.create({
                data: {
                    reference,
                    type,
                    totalAmount,
                    sellerCount: sellerIds.length,
                    payoutCount: payouts.length,
                    documentUrl,
                    documentName,
                    documentSize,
                    recordedByUserId: operatorId,
                    recordedAt: now,
                },
            });

            for (const payout of payouts) {
                await tx.payout.update({
                    where: { id: payout.id },
                    data: { status: PayoutStatus.PAID, paidAt: now, paymentRecordId: created.id },
                });
                await tx.payoutStatusLog.create({
                    data: {
                        payoutId: payout.id,
                        fromStatus: PayoutStatus.PROCESSING,
                        toStatus: PayoutStatus.PAID,
                        changedBy: operatorId,
                        reason: `${type} payment recorded: ${reference}`,
                    },
                });
            }

            return created;
        });

        return {
            message: 'Payout recorded successfully',
            reference: record.reference,
            type: record.type,
            totalAmount,
            sellerCount: sellerIds.length,
            payoutCount: payouts.length,
            recordedAt: now,
            skipped: ids.length - payouts.length,
            payouts: payouts.map((p) => ({
                storeName: p.seller.store?.storeName ?? null,
                trackingNo: p.order.orderId,
                amount: Number(p.netAmount),
            })),
        };
    }

    async getPayoutHistory(dto: ListPaymentRecordsDto) {
        const page = dto.page ?? 1;
        const limit = dto.limit ?? 20;
        const skip = (page - 1) * limit;
        const where: any = {};
        if (dto.type) where.type = dto.type;

        const [records, total] = await Promise.all([
            this.prisma.paymentRecord.findMany({
                where,
                orderBy: { recordedAt: 'desc' },
                skip,
                take: limit,
                include: { recordedBy: { select: { fullName: true } } },
            }),
            this.prisma.paymentRecord.count({ where }),
        ]);

        return {
            data: records.map((r) => ({
                id: r.id,
                payoutId: r.reference,
                date: r.recordedAt,
                type: r.type,
                sellerCount: r.sellerCount,
                payoutCount: r.payoutCount,
                recordedBy: r.recordedBy.fullName,
                totalPaid: Number(r.totalAmount),
            })),
            pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        };
    }

    async getPaymentRecordDetail(recordId: string) {
        const record = await this.prisma.paymentRecord.findUnique({
            where: { id: recordId },
            include: {
                payouts: {
                    select: {
                        id: true,
                        netAmount: true,
                        order: { select: { orderId: true } },
                        seller: { select: { partnerId: true, store: { select: { storeName: true } } } },
                    },
                },
                recordedBy: { select: { fullName: true, userId: true } },
            },
        });

        if (!record) throw new NotFoundException('Payment record not found');

        return {
            id: record.id,
            reference: record.reference,
            type: record.type,
            totalAmount: Number(record.totalAmount),
            sellerCount: record.sellerCount,
            payoutCount: record.payoutCount,
            recordedAt: record.recordedAt,
            recordedBy: record.recordedBy,
            referenceDocument: {
                url: await this.s3.getSignedUrl(record.documentUrl),
                name: record.documentName,
                size: record.documentSize,
            },
            payouts: record.payouts.map((p) => ({
                id: p.id,
                orderId: p.order.orderId,
                storeName: p.seller.store?.storeName,
                sellerId: p.seller.partnerId,
                amount: Number(p.netAmount),
            })),
        };
    }

    private derivePayoutType(sellerCount: number, orderCount: number): PaymentRecordType {
        if (sellerCount <= 1) {
            return orderCount <= 1 ? PaymentRecordType.ORDER : PaymentRecordType.SELLER;
        }
        return orderCount === sellerCount ? PaymentRecordType.BATCH : PaymentRecordType.BULK;
    }

    private async generatePaymentReference(): Promise<string> {
        const now = new Date();
        const yy = String(now.getFullYear()).slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const count = await this.prisma.paymentRecord.count();
        const seq = String(count + 1).padStart(4, '0');
        return `PAY-EC-LK-${yy}${mm}${dd}-${seq}`;
    }

    private maskAccount(accountNumber: string | null): string | null {
        if (!accountNumber) return null;
        const visible = accountNumber.slice(-4);
        return `**** ${visible}`;
    }

    private buildOrderBy(sort: PayoutSortBy) {
        switch (sort) {
            case PayoutSortBy.HIGHEST_VALUE: return { netAmount: 'desc' as const };
            case PayoutSortBy.LOWEST_VALUE:  return { netAmount: 'asc' as const };
            case PayoutSortBy.NEWEST:        return { updatedAt: 'desc' as const };
            case PayoutSortBy.OLDEST:        return { updatedAt: 'asc' as const };
        }
    }

    private formatListItem(p: any) {
        return {
            id: p.id,
            orderId: p.order.orderId,
            storeName: p.seller.store?.storeName ?? null,
            itemCount: p.order.items.reduce((s: number, i: any) => s + i.quantity, 0),
            date: p.updatedAt,
            status: p.status,
            totalEarnings: Number(p.netAmount),
            platformProfit: Number(p.platformProfit),
        };
    }
}
