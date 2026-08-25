import {
    BadRequestException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProductStatus } from '@prisma/client';
import { WISHLIST_CACHE, WishlistCachePort } from '../cache/wishlist-cache.port';
import { AddWishlistItemDto, WishlistQueryDto } from '../dto/wishlist.dto';
import { buildWishlistDateFilter } from '../filters/wishlist-date.filter';
import { WISHLIST_DEFAULT_MAX_ITEMS } from '../wishlist.constants';
import { ProductIdResolver } from './product-id.resolver';
import { WishlistItemMapper } from './wishlist-item.mapper';
import { WishlistRepository } from './wishlist.repository';

@Injectable()
export class WishlistService {
    private readonly logger = new Logger(WishlistService.name);
    private readonly maxItems: number;

    constructor(
        private readonly repo: WishlistRepository,
        private readonly resolver: ProductIdResolver,
        private readonly mapper: WishlistItemMapper,
        @Inject(WISHLIST_CACHE) private readonly cache: WishlistCachePort,
        private readonly config: ConfigService,
    ) {
        this.maxItems = this.config.get<number>('WISHLIST_MAX_ITEMS', WISHLIST_DEFAULT_MAX_ITEMS);
    }

    // ─── Add item ─────────────────────────────────────────────────────────────

    async addItem(userId: string, dto: AddWishlistItemDto) {
        const productId = await this.resolver.resolveAvailableProductId(dto.productId);

        const currentCount = await this.repo.countByUserId(userId);
        if (currentCount >= this.maxItems) {
            throw new BadRequestException(`Wishlist limit of ${this.maxItems} items reached`);
        }

        const item = await this.repo.addItemTransactional(userId, productId);
        await this.safeInvalidate(userId);

        return {
            wishlistItemId: item.id,
            productId,
            addedAt: item.addedAt,
        };
    }

    // ─── Remove item ──────────────────────────────────────────────────────────

    async removeItem(userId: string, rawProductId: string) {
        const item = await this.repo.findItemIdByUserAndProduct(userId, rawProductId);
        if (!item) throw new NotFoundException('Item not in wishlist');

        await this.repo.deleteItem(item.id);
        await this.safeInvalidate(userId);

        return { message: 'Removed from wishlist' };
    }

    // ─── Paginated wishlist ───────────────────────────────────────────────────

    async getWishlist(userId: string, query: WishlistQueryDto) {
        const { q, filter, year, page = 1, limit = 20 } = query;
        const addedAtFilter = buildWishlistDateFilter(filter, year);
        const hasListFilters = !!(q?.trim() || addedAtFilter);

        const productWhere: Record<string, unknown> = {
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
        };
        if (q?.trim()) {
            productWhere.title = { contains: q.trim(), mode: 'insensitive' };
        }

        const where: Record<string, unknown> = {
            wishlist: { userId },
            product: productWhere,
        };
        if (addedAtFilter) where.addedAt = addedAtFilter;

        const itemsPromise = this.repo.findPaginatedItems(where as any, page, limit);
        const totalPromise = hasListFilters
            ? this.repo.countItems(where as any)
            : this.resolveUnfilteredTotal(userId);

        const [items, total] = await Promise.all([itemsPromise, totalPromise]);
        const totalPages = Math.ceil(total / limit);

        return {
            items: items.map((item) => ({
                wishlistItemId: item.id,
                addedAt: item.addedAt,
                product: this.mapper.toListItem(item.product),
            })),
            pagination: {
                total,
                page,
                limit,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1,
            },
        };
    }

    // ─── Count (badge) ────────────────────────────────────────────────────────
    // Always uses countAvailableByUserId (APPROVED + availability:true) so the badge
    // matches exactly what GET /wishlist returns. The Redis set stores ALL product IDs
    // including deactivated ones, so cache.getCount() would over-count — skip it here.

    async getCount(userId: string) {
        const count = await this.repo.countAvailableByUserId(userId);
        return { count };
    }

    // ─── Single check ─────────────────────────────────────────────────────────

    async checkWishlisted(userId: string, rawProductId: string) {
        const isWishlisted = await this.isWishlisted(userId, rawProductId);
        return { isWishlisted };
    }

    // ─── Targeted check (Redis SISMEMBER when cached) ───────────────────────

    async isWishlisted(userId: string, rawProductId: string): Promise<boolean> {
        let productId: string;
        try {
            productId = await this.resolver.resolveToInternalId(rawProductId);
        } catch (e) {
            if (e instanceof NotFoundException) return false;
            throw e;
        }

        if (this.isCacheEnabled()) {
            try {
                const cached = await this.cache.isProductWishlisted(userId, productId);
                if (cached !== null) return cached;
            } catch {
                this.logger.warn('Redis membership read failed, falling back to full set');
            }
        }

        return (await this.getWishlistedProductIds(userId)).has(productId);
    }

    // ─── Batch ids (marketplace / home) ───────────────────────────────────────

    async getWishlistedProductIds(userId: string): Promise<Set<string>> {
        if (this.isCacheEnabled()) {
            try {
                const cached = await this.cache.getProductIds(userId);
                if (cached !== null) return new Set(cached);
            } catch {
                this.logger.warn('Redis read failed, falling back to DB');
            }
        }

        const rows = await this.repo.findProductIdsByUserId(userId);
        const ids = new Set(rows.map((r) => r.productId));

        if (this.isCacheEnabled()) {
            try {
                await this.cache.setProductIds(userId, [...ids]);
            } catch {
                /* DB result still valid */
            }
        }

        return ids;
    }

    // ─── Cache invalidation (account deletion, etc.) ──────────────────────────

    async invalidateCache(userId: string) {
        await this.safeInvalidate(userId);
    }

    // ─── Internal helpers ─────────────────────────────────────────────────────

    private isCacheEnabled(): boolean {
        return this.config.get<string>('WISHLIST_CACHE_ENABLED', 'true') === 'true';
    }

    private async safeInvalidate(userId: string) {
        if (!this.isCacheEnabled()) return;
        try {
            await this.cache.invalidate(userId);
        } catch {
            this.logger.warn(`Failed to invalidate wishlist cache for user ${userId}`);
        }
    }

    private async safePopulateCache(userId: string) {
        if (!this.isCacheEnabled()) return;
        try {
            const rows = await this.repo.findProductIdsByUserId(userId);
            await this.cache.setProductIds(userId, rows.map((r) => r.productId));
        } catch {
            /* non-fatal */
        }
    }

    private async resolveUnfilteredTotal(userId: string): Promise<number> {
        if (this.isCacheEnabled()) {
            try {
                const cached = await this.cache.getCount(userId);
                if (cached !== null) return cached;
            } catch {
                this.logger.warn('Redis count read failed for list total, falling back to DB');
            }
        }

        const total = await this.repo.countAvailableByUserId(userId);
        await this.safePopulateCache(userId);
        return total;
    }
}
