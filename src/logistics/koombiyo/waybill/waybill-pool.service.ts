import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { KoombiyoHttpService } from '../http/koombiyo-http.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class WaybillPoolService {
    private readonly logger = new Logger(WaybillPoolService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly koombiyo: KoombiyoHttpService,
        private readonly config: ConfigService,
    ) {}

    /**
     * Dequeues one unused waybill from the pool atomically.
     * Returns null if the pool is empty.
     */
    async dequeue(tx: any, orderId: string): Promise<string | null> {
        const waybill = await tx.koombiyoWaybill.findFirst({
            where: { isUsed: false },
            orderBy: { id: 'asc' },
        });
        if (!waybill) return null;

        await tx.koombiyoWaybill.update({
            where: { id: waybill.id },
            data: { isUsed: true, usedAt: new Date(), orderId },
        });
        return waybill.waybillNumber;
    }

    /**
     * Returns a waybill to the pool (called on Koombiyo Add Order failure or cancellation).
     */
    async release(waybillNumber: string): Promise<void> {
        await this.prisma.koombiyoWaybill.update({
            where: { waybillNumber },
            data: { isUsed: false, usedAt: null, orderId: null },
        });
    }

    /**
     * Fetches waybills from Koombiyo and upserts into the pool.
     * Called by the daily cron when pool drops below minimum threshold.
     */
    async refill(): Promise<number> {
        const minPool = Number(this.config.get('KOOMBIYO_WAYBILL_POOL_MIN', '20'));
        const available = await this.prisma.koombiyoWaybill.count({ where: { isUsed: false } });

        if (available >= minPool) {
            this.logger.log(`Waybill pool sufficient (${available} available). Skipping refill.`);
            return 0;
        }

        const limit = Number(this.config.get('KOOMBIYO_WAYBILL_POOL_REFILL_LIMIT', '50'));
        this.logger.log(`Pool low (${available}). Fetching ${limit} waybills from Koombiyo...`);

        let data: any;
        try {
            data = await this.koombiyo.getWaybills(limit);
        } catch (err: any) {
            this.logger.error(`Failed to fetch waybills: ${err.message}`);
            return 0;
        }

        let rawWaybills: any[] = Array.isArray(data) ? data : (data?.waybills ?? data?.data ?? []);
        if (!rawWaybills.length) {
            this.logger.warn('Koombiyo returned no waybills');
            return 0;
        }

        // Parse waybills from different possible response formats
        const waybills: string[] = rawWaybills.map((w: any) => {
            if (typeof w === 'string') return w.trim();
            if (typeof w === 'object') {
                const value = w.waybill_id || w.waybillId || w.barcode || w.id || w.number || String(w).trim();
                return String(value).trim();
            }
            return String(w).trim();
        }).filter((w: string) => w && w.length > 0);

        if (!waybills.length) {
            this.logger.warn('Failed to parse waybills from Koombiyo response');
            return 0;
        }

        // ─── Sync step: Remove waybills that were consumed externally ──────────
        // If a waybill is in our DB but NOT in Koombiyo's current list,
        // it was consumed manually/externally and should be removed
        const koombiyoWaybillSet = new Set(waybills);
        const ourAvailableWaybills = await this.prisma.koombiyoWaybill.findMany({
            where: { isUsed: false },
            select: { id: true, waybillNumber: true },
        });

        let removed = 0;
        for (const ours of ourAvailableWaybills) {
            if (!koombiyoWaybillSet.has(ours.waybillNumber)) {
                // Waybill was in our pool but is no longer available from Koombiyo
                // It was consumed externally
                await this.prisma.koombiyoWaybill.delete({ where: { id: ours.id } });
                removed++;
                this.logger.log(`Removed externally-consumed waybill: ${ours.waybillNumber}`);
            }
        }

        let added = 0;
        for (const number of waybills) {
            const exists = await this.prisma.koombiyoWaybill.findUnique({ where: { waybillNumber: number } });
            if (!exists) {
                await this.prisma.koombiyoWaybill.create({ data: { waybillNumber: number } });
                added++;
            }
        }
        this.logger.log(`Waybill pool sync complete: ${removed} externally-consumed removed, ${added} new added`);
        return added;
    }

    async poolSize(): Promise<{ total: number; available: number; used: number }> {
        const [total, used] = await Promise.all([
            this.prisma.koombiyoWaybill.count(),
            this.prisma.koombiyoWaybill.count({ where: { isUsed: true } }),
        ]);
        return { total, available: total - used, used };
    }
}
