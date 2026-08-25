import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { RejectionReasonSection } from '@prisma/client';
import type { Prisma } from '@prisma/client';

@Injectable()
export class RejectionReasonsService {
    constructor(private prisma: PrismaService) { }

    async list(section?: RejectionReasonSection | string, fieldName?: string) {
        const where: any = { isActive: true };
        if (section) where.section = section as RejectionReasonSection;
        if (fieldName) where.fieldName = fieldName;

        const reasons = await this.prisma.rejectionReason.findMany({
            where,
            orderBy: [{ section: 'asc' }, { fieldName: 'asc' }, { code: 'asc' }],
        });

        // Group by section and fieldName
        const grouped: any = {};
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

    async get(id: string) {
        const r = await this.prisma.rejectionReason.findUnique({ where: { id } });
        if (!r) throw new NotFoundException('Rejection reason not found');
        return r;
    }

    async findByIds(ids: string[]) {
        if (!ids || ids.length === 0) return [];
        return this.prisma.rejectionReason.findMany({ where: { id: { in: ids }, isActive: true } });
    }

    async create(data: { section: RejectionReasonSection | string; fieldName: string; code?: string; label: string; createdByAdminId?: string }) {
        // Allow code to be optional (Super Admin can omit code)
        const payload: Prisma.RejectionReasonCreateInput = {
            section: data.section as RejectionReasonSection,
            fieldName: data.fieldName,
            code: data.code || null,
            label: data.label,
            isActive: true,
            createdByAdminId: data.createdByAdminId || null,
        } as any;

        return this.prisma.rejectionReason.create({ data: payload });
    }

    async update(id: string, data: Partial<{ code: string; label: string; isActive: boolean }>) {
        return this.prisma.rejectionReason.update({ where: { id }, data });
    }

    async delete(id: string) {
        return this.prisma.rejectionReason.delete({ where: { id } });
    }
}
