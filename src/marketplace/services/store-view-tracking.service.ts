import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

const VIEW_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

@Injectable()
export class StoreViewTrackingService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Record a store view and increment viewCount if this is a fresh view
     * (outside the 24-hour cooldown window for that user/device).
     *
     * Accepts the public storeId (PTS-LK-EC-XXXXXXXX) and resolves to internal id internally.
     * Fire-and-forget: never awaited by callers, never throws.
     */
    async trackView(
        publicStoreId: string,
        userId: string | null,
        guestId: string | null,
    ): Promise<void> {
        try {
            const store = await this.prisma.store.findUnique({
                where: { storeId: publicStoreId },
                select: { id: true },
            });
            if (!store) return;

            const storeId = store.id;
            const now = new Date();
            const cooldownCutoff = new Date(now.getTime() - VIEW_COOLDOWN_MS);

            if (userId) {
                await this.trackLoggedInView(storeId, userId, now, cooldownCutoff);
            } else if (guestId) {
                await this.trackGuestView(storeId, guestId, now, cooldownCutoff);
            }
        } catch {
            // Silent — tracking must never affect the store profile response
        }
    }

    private async trackLoggedInView(
        storeId: string,
        userId: string,
        now: Date,
        cooldownCutoff: Date,
    ): Promise<void> {
        const existing = await this.prisma.userStoreView.findUnique({
            where: { userId_storeId: { userId, storeId } },
            select: { viewedAt: true },
        });

        const isNew = !existing || existing.viewedAt < cooldownCutoff;

        await this.prisma.userStoreView.upsert({
            where: { userId_storeId: { userId, storeId } },
            create: { userId, storeId, viewedAt: now },
            update: { viewedAt: now },
        });

        if (isNew) this.incrementViewCount(storeId);
    }

    private async trackGuestView(
        storeId: string,
        guestId: string,
        now: Date,
        cooldownCutoff: Date,
    ): Promise<void> {
        const existing = await this.prisma.storeViewSession.findUnique({
            where: { guestId_storeId: { guestId, storeId } },
            select: { viewedAt: true },
        });

        const isNew = !existing || existing.viewedAt < cooldownCutoff;

        await this.prisma.storeViewSession.upsert({
            where: { guestId_storeId: { guestId, storeId } },
            create: { guestId, storeId, viewedAt: now },
            update: { viewedAt: now },
        });

        if (isNew) this.incrementViewCount(storeId);
    }

    /**
     * Transfer guest store view history to the user account after login.
     * Does NOT increment viewCount — it was already counted when the guest viewed.
     */
    async syncGuestViews(userId: string, guestId: string): Promise<void> {
        const guestViews = await this.prisma.storeViewSession.findMany({
            where: { guestId },
            select: { storeId: true, viewedAt: true },
        });

        for (const gv of guestViews) {
            const existing = await this.prisma.userStoreView.findUnique({
                where: { userId_storeId: { userId, storeId: gv.storeId } },
                select: { viewedAt: true },
            });

            if (!existing) {
                await this.prisma.userStoreView.create({
                    data: { userId, storeId: gv.storeId, viewedAt: gv.viewedAt },
                });
            } else if (gv.viewedAt > existing.viewedAt) {
                // Keep the most recent timestamp — do NOT re-increment viewCount
                await this.prisma.userStoreView.update({
                    where: { userId_storeId: { userId, storeId: gv.storeId } },
                    data: { viewedAt: gv.viewedAt },
                });
            }
        }
    }

    private incrementViewCount(storeId: string): void {
        this.prisma.store
            .update({ where: { id: storeId }, data: { viewCount: { increment: 1 } } })
            .catch(() => {});
    }

    // Purge guest sessions older than 30 days every night at 03:15
    @Cron('15 3 * * *')
    async cleanupOldGuestSessions(): Promise<void> {
        const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        await this.prisma.storeViewSession.deleteMany({ where: { viewedAt: { lt: cutoff } } });
    }
}
