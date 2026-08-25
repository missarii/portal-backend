import { Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus, ProductType, SellerStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
    PRODUCT_LIST_INCLUDE,
    mapToListItem,
    getDisplayPrice,
    getOfferPrice,
} from '../helpers/product.helpers';
import { OfferCleanupService } from './offer-cleanup.service';
import { WishlistService } from '../../wishlist/services/wishlist.service';

@Injectable()
export class HomeService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly offerCleanup: OfferCleanupService,
        private readonly wishlistService: WishlistService,
    ) {}

    private async wishlistedIds(userId: string | null): Promise<Set<string>> {
        if (!userId) return new Set();
        return this.wishlistService.getWishlistedProductIds(userId);
    }

    // ─── 1. New Arrivals ──────────────────────────────────────────────────────

    async getNewArrivals(search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const where: any = {
            status: ProductStatus.APPROVED,
            availability: true,
            approvedAt: { gte: thirtyDaysAgo },
            seller: { store: { isHolidayMode: false } },
            ...this.buildSearchCondition(search),
        };

        const [products, total] = await Promise.all([
            this.prisma.product.findMany({
                where,
                include: PRODUCT_LIST_INCLUDE,
                orderBy: { approvedAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const totalPages = Math.ceil(total / limit);
        return {
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: ids.has(p.id) })),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── 2. Featured Categories (L1) ─────────────────────────────────────────

    async getFeaturedCategories() {
        const categories = await this.prisma.category.findMany({
            where: { level: 1, isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: { id: true, name: true, slug: true, iconUrl: true, sortOrder: true },
        });

        const data = await Promise.all(
            categories.map(async (cat) => {
                const productCount = await this.prisma.product.count({
                    where: {
                        categoryLevel1Id: cat.id,
                        status: ProductStatus.APPROVED,
                        availability: true,
                        seller: { store: { isHolidayMode: false } },
                    },
                });
                return { ...cat, productCount };
            }),
        );

        return { data };
    }

    // ─── 3. Top Brands ───────────────────────────────────────────────────────

    async getTopBrands(limit: number) {
        const brands = await this.prisma.brand.findMany({
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
                id: true,
                name: true,
                logoUrl: true,
                sortOrder: true,
                _count: {
                    select: {
                        products: {
                            where: { status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } } },
                        },
                    },
                },
            },
        });

        const data = brands
            .filter(b => b._count.products > 0)
            .slice(0, limit)
            .map(b => ({
                id: b.id,
                name: b.name,
                logoUrl: b.logoUrl ?? null,
                productCount: b._count.products,
            }));

        return { data };
    }

    // ─── 4. Deals & Offers ────────────────────────────────────────────────────

    async getDeals(search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const now = new Date();
        const searchCond = this.buildSearchCondition(search);

        const products = await this.prisma.product.findMany({
            where: {
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
                ...searchCond,
                OR: [
                    {
                        productType: ProductType.SINGLE,
                        singleProduct: {
                            hasOfferPrice: true,
                            AND: [
                                { OR: [{ offerValidFrom: null }, { offerValidFrom: { lte: now } }] },
                                { OR: [{ offerValidTo: null }, { offerValidTo: { gte: now } }] },
                            ],
                        },
                    },
                    {
                        productType: ProductType.VARIABLE,
                        variableProduct: {
                            variants: {
                                some: {
                                    offerPrice: { not: null },
                                    isEnabled: true,
                                    AND: [
                                        { OR: [{ offerValidFrom: null }, { offerValidFrom: { lte: now } }] },
                                        { OR: [{ offerValidTo: null }, { offerValidTo: { gte: now } }] },
                                    ],
                                },
                            },
                        },
                    },
                ],
            },
            include: PRODUCT_LIST_INCLUDE,
            orderBy: { publishedAt: 'desc' },
        });

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const withDiscount = products.map(p => {
            const display = getDisplayPrice(p);
            const offer = getOfferPrice(p);
            const discountPercentage =
                offer !== null && display > 0
                    ? Math.round(((display - offer) / display) * 100)
                    : 0;
            return { ...mapToListItem(p), discountPercentage, isWishlisted: ids.has(p.id) };
        });

        withDiscount.sort((a, b) => b.discountPercentage - a.discountPercentage);

        const total = withDiscount.length;
        const totalPages = Math.ceil(total / limit);
        const skip = (page - 1) * limit;

        return {
            data: withDiscount.slice(skip, skip + limit),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── 5. Products by Category slug ────────────────────────────────────────

    async getProductsByCategory(slug: string, search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const category = await this.prisma.category.findUnique({
            where: { slug },
            select: { id: true, name: true, level: true, slug: true, iconUrl: true },
        });

        if (!category) throw new NotFoundException(`Category not found: ${slug}`);

        const categoryFilter = await this.buildCategoryFilter(category);
        const where: any = {
            ...categoryFilter,
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
            ...this.buildSearchCondition(search),
        };

        const [products, total] = await Promise.all([
            this.prisma.product.findMany({
                where,
                include: PRODUCT_LIST_INCLUDE,
                orderBy: { publishedAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const totalPages = Math.ceil(total / limit);

        return {
            category: {
                id: category.id,
                name: category.name,
                slug: category.slug,
                iconUrl: category.iconUrl ?? null,
                level: category.level,
            },
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: ids.has(p.id) })),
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

    // ─── 6. New Stores (approved within last 30 days) ────────────────────────

    async getNewStores(limit: number) {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

        const sellers = await this.prisma.sellerAccount.findMany({
            where: {
                isRegistrationComplete: true,
                status: SellerStatus.ACTIVE,
                store: { approvedAt: { gte: thirtyDaysAgo }, isHolidayMode: false },
            },
            include: {
                store: {
                    select: {
                        storeId: true,
                        storeName: true,
                        logo: true,
                        description: true,
                        approvedAt: true,
                        createdAt: true,
                    },
                },
                _count: {
                    select: {
                        products: {
                            where: { status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } } },
                        },
                    },
                },
            },
            orderBy: { store: { approvedAt: 'desc' } },
        });

        const data = sellers
            .filter(s => s.store && s._count.products > 0)
            .slice(0, limit)
            .map(s => ({
                id: s.id,
                storeId: s.store!.storeId,
                storeName: s.store!.storeName ?? null,
                logo: s.store!.logo ?? null,
                description: s.store!.description ?? null,
                productCount: s._count.products,
                approvedAt: s.store!.approvedAt,
                joinedAt: s.store!.createdAt,
            }));

        return { data };
    }

    // ─── 7. Recently Viewed (logged-in) ──────────────────────────────────────

    async getRecentlyViewed(userId: string, search: string | undefined, page: number, limit: number) {
        const views = await this.prisma.userProductView.findMany({
            where: { userId },
            include: { product: { include: PRODUCT_LIST_INCLUDE } },
            orderBy: { viewedAt: 'desc' },
        });

        const searchTerm = search?.trim().toLowerCase() ?? '';
        const filteredViews = views.filter(v => {
            if (v.product.status !== ProductStatus.APPROVED || !v.product.availability) return false;
            if (v.product.seller?.store?.isHolidayMode) return false;
            if (searchTerm) return v.product.title.toLowerCase().includes(searchTerm);
            return true;
        });

        await this.offerCleanup.runForList(filteredViews.map(v => v.product));

        const ids = await this.wishlistedIds(userId);
        const total = filteredViews.length;
        const totalPages = Math.ceil(total / limit);
        const skip = (page - 1) * limit;
        const paged = filteredViews.slice(skip, skip + limit);

        return {
            data: paged.map(v => ({ ...mapToListItem(v.product), viewedAt: v.viewedAt, isWishlisted: ids.has(v.product.id) })),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── 8. Trending (highest viewCount) ────────────────────────────────────

    async getTrending(search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const where: any = { status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } }, ...this.buildSearchCondition(search) };

        const [products, total] = await Promise.all([
            this.prisma.product.findMany({
                where,
                include: PRODUCT_LIST_INCLUDE,
                orderBy: { viewCount: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const totalPages = Math.ceil(total / limit);
        return {
            data: products.map(p => ({ ...mapToListItem(p), viewCount: p.viewCount, isWishlisted: ids.has(p.id) })),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── 9. Wholesale Highlights ──────────────────────────────────────────────

    async getWholesaleHighlights(search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const where: any = {
            status: ProductStatus.APPROVED,
            availability: true,
            productType: { in: [ProductType.WHOLESALE_SINGLE, ProductType.WHOLESALE_VARIABLE] },
            seller: { store: { isHolidayMode: false } },
            ...this.buildSearchCondition(search),
        };

        const [products, total] = await Promise.all([
            this.prisma.product.findMany({
                where,
                include: PRODUCT_LIST_INCLUDE,
                orderBy: { publishedAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const totalPages = Math.ceil(total / limit);
        return {
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: ids.has(p.id) })),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── Batch product fetch (for guest recently-viewed) ─────────────────────

    async batchGetProducts(ids: string[], userId: string | null = null, page = 1, limit = 20) {
        if (!ids.length) return { data: [], pagination: { total: 0, page, limit, totalPages: 0, hasNext: false, hasPrev: false } };

        const products = await this.prisma.product.findMany({
            where: {
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
                OR: [{ id: { in: ids } }, { productId: { in: ids } }],
            },
            include: PRODUCT_LIST_INCLUDE,
        });

        await this.offerCleanup.runForList(products);

        const byId = new Map<string, any>();
        for (const p of products) {
            byId.set(p.id, p);
            if (p.productId) byId.set(p.productId, p);
        }

        const seen = new Set<string>();
        const ordered: any[] = [];
        for (const id of ids) {
            const p = byId.get(id);
            if (p && !seen.has(p.id)) {
                ordered.push(p);
                seen.add(p.id);
            }
        }

        const total = ordered.length;
        const totalPages = Math.ceil(total / limit);
        const paged = ordered.slice((page - 1) * limit, page * limit);

        const wishlistedIds = await this.wishlistedIds(userId);
        return {
            data: paged.map(p => ({ ...mapToListItem(p), isWishlisted: wishlistedIds.has(p.id) })),
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── 10. Top Picks For You ───────────────────────────────────────────────

    async getTopPicks(userId: string | null, guestId: string | null, search: string | undefined, page: number, limit: number) {
        let viewedProductIds: string[] = [];

        if (userId) {
            const views = await this.prisma.userProductView.findMany({
                where: { userId },
                select: { productId: true },
                orderBy: { viewedAt: 'desc' },
                take: 20,
            });
            viewedProductIds = views.map(v => v.productId);
        } else if (guestId) {
            const sessions = await this.prisma.productViewSession.findMany({
                where: { guestId },
                select: { productId: true },
                orderBy: { viewedAt: 'desc' },
                take: 20,
            });
            viewedProductIds = sessions.map(s => s.productId);
        }

        if (viewedProductIds.length > 0) {
            const viewedProducts = await this.prisma.product.findMany({
                where: { id: { in: viewedProductIds } },
                select: { categoryLevel3Id: true, brandId: true },
            });

            const catCount = new Map<string, number>();
            const brandCount = new Map<string, number>();
            for (const p of viewedProducts) {
                if (p.categoryLevel3Id)
                    catCount.set(p.categoryLevel3Id, (catCount.get(p.categoryLevel3Id) ?? 0) + 1);
                if (p.brandId)
                    brandCount.set(p.brandId, (brandCount.get(p.brandId) ?? 0) + 1);
            }

            const topCategoryIds = [...catCount.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([id]) => id);

            const topBrandIds = [...brandCount.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 2)
                .map(([id]) => id);

            const orConditions: any[] = [];
            if (topCategoryIds.length > 0) orConditions.push({ categoryLevel3Id: { in: topCategoryIds } });
            if (topBrandIds.length > 0) orConditions.push({ brandId: { in: topBrandIds } });

            if (orConditions.length > 0) {
                const where: any = {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    seller: { store: { isHolidayMode: false } },
                    id: { notIn: viewedProductIds },
                    OR: orConditions,
                    ...this.buildSearchCondition(search),
                };

                const [products, total] = await Promise.all([
                    this.prisma.product.findMany({
                        where,
                        include: PRODUCT_LIST_INCLUDE,
                        orderBy: { viewCount: 'desc' },
                        skip: (page - 1) * limit,
                        take: limit,
                    }),
                    this.prisma.product.count({ where }),
                ]);

                await this.offerCleanup.runForList(products);

                const ids = await this.wishlistedIds(userId);
                const totalPages = Math.ceil(total / limit);
                return {
                    data: products.map(p => ({ ...mapToListItem(p), isWishlisted: ids.has(p.id) })),
                    basis: 'history' as const,
                    pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
                };
            }
        }

        // Fallback: trending
        const where: any = { status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } }, ...this.buildSearchCondition(search) };

        const [products, total] = await Promise.all([
            this.prisma.product.findMany({
                where,
                include: PRODUCT_LIST_INCLUDE,
                orderBy: { viewCount: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            this.prisma.product.count({ where }),
        ]);

        await this.offerCleanup.runForList(products);

        const ids = await this.wishlistedIds(userId);
        const totalPages = Math.ceil(total / limit);
        return {
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: ids.has(p.id) })),
            basis: 'trending' as const,
            pagination: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
        };
    }

    // ─── Search condition builder ─────────────────────────────────────────────

    private buildSearchCondition(search: string | undefined): object {
        const term = search?.trim() ?? '';
        if (!term) return {};
        return {
            AND: [{
                OR: [
                    { title: { contains: term, mode: 'insensitive' } },
                    { titleLower: { contains: term.toLowerCase() } },
                    { searchKeywords: { hasSome: [term.toLowerCase()] } },
                    { brand: { name: { contains: term, mode: 'insensitive' } } },
                ],
            }],
        };
    }

    // ─── Category filter builder ──────────────────────────────────────────────

    private async buildCategoryFilter(
        category: { id: string; level: number },
    ): Promise<Record<string, any>> {
        if (category.level === 3) return { categoryLevel3Id: category.id };

        if (category.level === 2) {
            const children = await this.prisma.category.findMany({
                where: { parentId: category.id },
                select: { id: true },
            });
            return { categoryLevel3Id: { in: children.map(c => c.id) } };
        }

        if (category.level === 1) {
            const level2s = await this.prisma.category.findMany({
                where: { parentId: category.id },
                select: { id: true },
            });
            const level3s = await this.prisma.category.findMany({
                where: { parentId: { in: level2s.map(c => c.id) } },
                select: { id: true },
            });
            return { categoryLevel3Id: { in: level3s.map(c => c.id) } };
        }

        return {};
    }
}
