import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

const VIEW_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

@Injectable()
export class ViewTrackingService {
    constructor(private readonly prisma: PrismaService) {}

    /**
     * Record a product view and increment viewCount if this is a fresh view
     * (outside the 24-hour cooldown window for that user/device).
     *
     * Fire-and-forget: never awaited by callers, never throws.
     */
    async trackView(
        productId: string,
        userId: string | null,
        guestId: string | null,
    ): Promise<void> {
        try {
            const now = new Date();
            const cooldownCutoff = new Date(now.getTime() - VIEW_COOLDOWN_MS);

            if (userId) {
                await this.trackLoggedInView(productId, userId, now, cooldownCutoff);
            } else if (guestId) {
                await this.trackGuestView(productId, guestId, now, cooldownCutoff);
            }
        } catch {
            // Silent — tracking must never affect the product detail response
        }
    }

    private async trackLoggedInView(
        productId: string,
        userId: string,
        now: Date,
        cooldownCutoff: Date,
    ): Promise<void> {
        const existing = await this.prisma.userProductView.findUnique({
            where: { userId_productId: { userId, productId } },
            select: { viewedAt: true },
        });

        const isNew = !existing || existing.viewedAt < cooldownCutoff;

        await this.prisma.userProductView.upsert({
            where: { userId_productId: { userId, productId } },
            create: { userId, productId, viewedAt: now },
            update: { viewedAt: now },
        });

        if (isNew) this.incrementViewCount(productId);
    }

    private async trackGuestView(
        productId: string,
        guestId: string,
        now: Date,
        cooldownCutoff: Date,
    ): Promise<void> {
        const existing = await this.prisma.productViewSession.findUnique({
            where: { guestId_productId: { guestId, productId } },
            select: { viewedAt: true },
        });

        const isNew = !existing || existing.viewedAt < cooldownCutoff;

        await this.prisma.productViewSession.upsert({
            where: { guestId_productId: { guestId, productId } },
            create: { guestId, productId, viewedAt: now },
            update: { viewedAt: now },
        });

        if (isNew) this.incrementViewCount(productId);
    }

    /**
     * Transfer guest view history to the user account after login.
     * Does NOT increment viewCount — it was already counted when the guest viewed.
     */
    async syncGuestViews(userId: string, guestId: string): Promise<void> {
        const guestViews = await this.prisma.productViewSession.findMany({
            where: { guestId },
            select: { productId: true, viewedAt: true },
        });

        for (const gv of guestViews) {
            const existing = await this.prisma.userProductView.findUnique({
                where: { userId_productId: { userId, productId: gv.productId } },
                select: { viewedAt: true },
            });

            if (!existing) {
                await this.prisma.userProductView.create({
                    data: { userId, productId: gv.productId, viewedAt: gv.viewedAt },
                });
            } else if (gv.viewedAt > existing.viewedAt) {
                // Keep the most recent timestamp — do NOT re-increment viewCount
                await this.prisma.userProductView.update({
                    where: { userId_productId: { userId, productId: gv.productId } },
                    data: { viewedAt: gv.viewedAt },
                });
            }
        }
    }

    private incrementViewCount(productId: string): void {
        this.prisma.product
            .update({ where: { id: productId }, data: { viewCount: { increment: 1 } } })
            .catch(() => {});
    }

    // Purge guest sessions older than 30 days every night at 03:00
    @Cron('0 3 * * *')
    async cleanupOldGuestSessions(): Promise<void> {
        const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        await this.prisma.productViewSession.deleteMany({ where: { viewedAt: { lt: cutoff } } });
    }
}
