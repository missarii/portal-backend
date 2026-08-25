import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { ProductRejectionReasonSection } from '@prisma/client';

@Injectable()
export class ProductRejectionReasonsService {
    constructor(private prisma: PrismaService) { }

    async list(section?: ProductRejectionReasonSection | string, fieldName?: string) {
        const where: any = { isActive: true };
        if (section) where.section = section as ProductRejectionReasonSection;
        if (fieldName) where.fieldName = fieldName;

        const reasons = await this.prisma.productRejectionReason.findMany({
            where,
            orderBy: [{ section: 'asc' }, { fieldName: 'asc' }, { code: 'asc' }],
        });

        // Group by section → fieldName
        const grouped: Record<string, Record<string, { id: string; code: string | null; label: string }[]>> = {};
        for (const reason of reasons) {
            if (!grouped[reason.section]) grouped[reason.section] = {};
            if (!grouped[reason.section][reason.fieldName]) grouped[reason.section][reason.fieldName] = [];
            grouped[reason.section][reason.fieldName].push({
                id: reason.id,
                code: reason.code,
                label: reason.label,
            });
        }

        return grouped;
    }

    async findByIds(ids: string[]) {
        if (!ids || ids.length === 0) return [];
        return this.prisma.productRejectionReason.findMany({
            where: { id: { in: ids }, isActive: true },
        });
    }

    async create(data: {
        section: ProductRejectionReasonSection | string;
        fieldName: string;
        code?: string;
        label: string;
        createdByAdminId?: string;
    }) {
        return this.prisma.productRejectionReason.create({
            data: {
                section: data.section as ProductRejectionReasonSection,
                fieldName: data.fieldName,
                code: data.code || null,
                label: data.label,
                isActive: true,
                createdByAdminId: data.createdByAdminId || null,
            } as any,
        });
    }

    async update(id: string, data: Partial<{ code: string; label: string; isActive: boolean }>) {
        const existing = await this.prisma.productRejectionReason.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Product rejection reason not found');
        return this.prisma.productRejectionReason.update({ where: { id }, data });
    }

    async delete(id: string) {
        const existing = await this.prisma.productRejectionReason.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Product rejection reason not found');
        return this.prisma.productRejectionReason.delete({ where: { id } });
    }
}
