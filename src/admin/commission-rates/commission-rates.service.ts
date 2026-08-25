import {
    Injectable,
    NotFoundException,
    BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateCommissionRateDto } from './dto/update-commission-rate.dto';

@Injectable()
export class AdminCommissionRatesService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * PATCH /admin/commission-rates/:categoryId
     * Set or update the commission rate for an L3 category.
     * Closes the current history entry and opens a new one.
     */
    async setRate(
        categoryId: string,
        dto: UpdateCommissionRateDto,
        adminId: string,
    ) {
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
            select: { id: true, name: true, level: true },
        });

        if (!category) {
            throw new NotFoundException('Category not found');
        }

        if (category.level !== 3) {
            throw new BadRequestException(
                'Commission rates can only be set on L3 (leaf) categories',
            );
        }

        const now = new Date();

        const existing = await this.prisma.commissionRate.findUnique({
            where: { categoryId },
            include: { history: { where: { effectiveTo: null }, take: 1 } },
        });

        if (existing) {
            if (Number(existing.rate) === dto.rate) {
                return this.formatResponse(existing, category.name);
            }

            const [updated] = await this.prisma.$transaction([
                // Close the current open history entry
                this.prisma.commissionRateHistory.updateMany({
                    where: { commissionRateId: existing.id, effectiveTo: null },
                    data: { effectiveTo: now },
                }),
                // Update the current rate
                this.prisma.commissionRate.update({
                    where: { categoryId },
                    data: { rate: dto.rate },
                }),
                // Open a new history entry
                this.prisma.commissionRateHistory.create({
                    data: {
                        commissionRateId: existing.id,
                        rate: dto.rate,
                        effectiveFrom: now,
                        effectiveTo: null,
                        changedByAdminId: adminId,
                    },
                }),
            ]);

            const refreshed = await this.prisma.commissionRate.findUnique({
                where: { categoryId },
            });

            return this.formatResponse(refreshed!, category.name);
        }

        // First-time set (should not normally happen after seeder runs, but handled gracefully)
        const created = await this.prisma.$transaction(async (tx) => {
            const rate = await tx.commissionRate.create({
                data: { categoryId, rate: dto.rate },
            });
            await tx.commissionRateHistory.create({
                data: {
                    commissionRateId: rate.id,
                    rate: dto.rate,
                    effectiveFrom: now,
                    effectiveTo: null,
                    changedByAdminId: adminId,
                },
            });
            return rate;
        });

        return this.formatResponse(created, category.name);
    }

    /**
     * GET /admin/commission-rates/:categoryId/history
     * Full audit trail for a single L3 category.
     */
    async getHistory(categoryId: string) {
        const commissionRate = await this.prisma.commissionRate.findUnique({
            where: { categoryId },
            include: {
                category: { select: { name: true, level: true } },
                history: {
                    orderBy: { effectiveFrom: 'desc' },
                    include: {
                        commissionRate: false,
                    },
                },
            },
        });

        if (!commissionRate) {
            throw new NotFoundException(
                'No commission rate found for this category',
            );
        }

        return {
            categoryId,
            categoryName: commissionRate.category.name,
            currentRate: Number(commissionRate.rate),
            history: commissionRate.history.map((h) => ({
                rate: Number(h.rate),
                effectiveFrom: h.effectiveFrom,
                effectiveTo: h.effectiveTo,
                changedByAdminId: h.changedByAdminId,
                createdAt: h.createdAt,
            })),
        };
    }

    private formatResponse(
        rate: { id: string; categoryId: string; rate: any; updatedAt: Date },
        categoryName: string,
    ) {
        return {
            categoryId: rate.categoryId,
            categoryName,
            rate: Number(rate.rate),
            updatedAt: rate.updatedAt,
        };
    }
}
