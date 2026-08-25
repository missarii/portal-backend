import { Injectable } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SearchService {
    constructor(private readonly prisma: PrismaService) {}

    // ─── Suggestions ──────────────────────────────────────────────────────────

    async getSuggestions(q: string | undefined, userId: string | null, guestId: string | null) {
        const term = q?.trim() ?? '';

        if (!term) {
            const [history, trending] = await Promise.all([
                this.getHistory(userId, guestId, 10),
                this.getTrending(8),
            ]);
            return { history, trending, suggestions: [] };
        }

        const suggestions = await this.getProductAndBrandSuggestions(term);
        return { history: [], trending: [], suggestions };
    }

    // ─── Record search (fire-and-forget) ─────────────────────────────────────

    recordSearch(term: string, userId: string | null, guestId: string | null): void {
        const normalized = term.trim().toLowerCase();
        if (!normalized) return;

        this.prisma.searchLog
            .create({ data: { term: normalized, userId, guestId } })
            .catch(() => {});
    }

    // ─── Clear history ────────────────────────────────────────────────────────

    async clearAllHistory(userId: string | null, guestId: string | null) {
        if (!userId && !guestId) return { message: 'Search history cleared' };
        const where = userId ? { userId } : { guestId };
        const { count } = await this.prisma.searchLog.deleteMany({ where });
        return { message: 'Search history cleared', deleted: count };
    }

    async clearOneTerm(term: string, userId: string | null, guestId: string | null) {
        if (!userId && !guestId) return { message: 'Search term removed from history', term };
        const normalized = term.trim().toLowerCase();
        const where = userId
            ? { userId, term: normalized }
            : { guestId, term: normalized };
        await this.prisma.searchLog.deleteMany({ where });
        return { message: 'Search term removed from history', term: normalized };
    }

    // ─── History ──────────────────────────────────────────────────────────────

    private async getHistory(
        userId: string | null,
        guestId: string | null,
        limit: number,
    ): Promise<string[]> {
        if (!userId && !guestId) return [];

        const where = userId ? { userId } : { guestId };

        const logs = await this.prisma.searchLog.findMany({
            where,
            orderBy: { searchedAt: 'desc' },
            select: { term: true },
            take: limit * 5,
        });

        // Deduplicate — keep most recent occurrence of each term
        const seen = new Set<string>();
        const result: string[] = [];
        for (const log of logs) {
            if (!seen.has(log.term)) {
                seen.add(log.term);
                result.push(log.term);
                if (result.length >= limit) break;
            }
        }
        return result;
    }

    // ─── Trending (L3 categories by total product viewCount) ─────────────────

    private async getTrending(limit: number): Promise<{ name: string; slug: string }[]> {
        const categories = await this.prisma.category.findMany({
            where: { level: 3, isActive: true },
            select: {
                name: true,
                slug: true,
                productsLevel3: {
                    where: { status: ProductStatus.APPROVED, availability: true },
                    select: { viewCount: true },
                },
            },
        });

        return categories
            .map(c => ({
                name: c.name,
                slug: c.slug,
                total: c.productsLevel3.reduce((sum, p) => sum + p.viewCount, 0),
            }))
            .filter(c => c.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, limit)
            .map(({ name, slug }) => ({ name, slug }));
    }

    // ─── Product & brand suggestions ──────────────────────────────────────────

    private async getProductAndBrandSuggestions(term: string) {
        const [products, brands] = await Promise.all([
            this.prisma.product.findMany({
                where: {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    title: { contains: term, mode: 'insensitive' },
                },
                select: { title: true, slug: true },
                orderBy: { viewCount: 'desc' },
                take: 6,
            }),
            this.prisma.brand.findMany({
                where: {
                    isActive: true,
                    name: { contains: term, mode: 'insensitive' },
                },
                select: { name: true },
                take: 3,
            }),
        ]);

        const results = [
            ...products.map(p => ({ type: 'product' as const, text: p.title, slug: p.slug })),
            ...brands.map(b => ({ type: 'brand' as const, text: b.name, slug: null })),
        ];

        return results.slice(0, 8);
    }
}
