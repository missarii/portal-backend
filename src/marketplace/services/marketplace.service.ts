import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductStatus, ProductType } from '@prisma/client';
import { ProductListQueryDto, MarketplaceSortBy } from '../dto/product-list.dto';
import { WishlistService } from '../../wishlist/services/wishlist.service';
import {
    ProductDetailDto,
    SingleProductDetails,
    VariableProductDetails,
    WholesaleSingleDetails,
    WholesaleVariableDetails,
    VariantLevelItem,
} from '../dto/product-detail.dto';
import {
    QuickAddResponseDto,
    VariableQuickAddDto,
    WholesaleVariableQuickAddDto,
} from '../dto/quick-add.dto';
import { SellerProfileDto, SellerProductsResponseDto } from '../dto/seller.dto';
import {
    PRODUCT_LIST_INCLUDE,
    mapToListItem,
    getDisplayPrice,
    resolveVideoUrl,
    extractWholesaleUnitPrice,
    CARTON_DISCOUNT_TYPES,
} from '../helpers/product.helpers';
import { isOfferActive } from '../helpers/offer.helpers';
import { OfferCleanupService } from './offer-cleanup.service';
import { DeliveryCalcService } from './delivery-calc.service';
import { getReturnConfig, RETURN_WINDOW_DAYS } from '../config/return-conditions';
import { ReturnPolicyDto, DeliveryInfoDto } from '../dto/product-detail.dto';

// ─── Prisma include for product detail ───────────────────────────────────────

const PRODUCT_DETAIL_INCLUDE = {
    singleProduct: true,
    variableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: {
                            images: {
                                include: { mediaFile: true },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: { s3Url: true } },
                        },
                        orderBy: { sortOrder: 'asc' as const },
                    },
                },
                orderBy: { sortOrder: 'asc' as const },
            },
            variants: {
                include: {
                    level1Option: { select: { id: true, name: true } },
                    level2Option: { select: { id: true, name: true } },
                    level3Option: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'asc' as const },
            },
        },
    },
    wholesaleSingleProduct: true,
    wholesaleVariableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: {
                            images: {
                                include: { mediaFile: true },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: { s3Url: true } },
                        },
                        orderBy: { sortOrder: 'asc' as const },
                    },
                },
                orderBy: { sortOrder: 'asc' as const },
            },
            variants: {
                include: {
                    level1Option: { select: { id: true, name: true } },
                    level2Option: { select: { id: true, name: true } },
                    level3Option: { select: { id: true, name: true } },
                },
                orderBy: { createdAt: 'asc' as const },
            },
        },
    },
    images: {
        include: { mediaFile: true },
        orderBy: { sortOrder: 'asc' as const },
    },
    videoFile: { select: { s3Url: true } },
    sizeGuideImage: { select: { s3Url: true } },
    categoryLevel3: {
        select: {
            id: true,
            name: true,
            returnConditionCode: true,
            parent: {
                select: {
                    id: true,
                    name: true,
                    parent: { select: { id: true, name: true } },
                },
            },
        },
    },
    brand: { select: { id: true, name: true } },
    importCountry: { select: { id: true, name: true } },
    seller: {
        select: {
            id: true,
            partnerId: true,
            store: {
                select: {
                    storeId: true,
                    storeName: true,
                    logo: true,
                    banner: true,
                    description: true,
                    isHolidayMode: true,
                    holidayModeEndDate: true,
                    createdAt: true,
                },
            },
        },
    },
} as const;

@Injectable()
export class MarketplaceService {

    constructor(
        private readonly prisma: PrismaService,
        private readonly offerCleanup: OfferCleanupService,
        private readonly wishlistService: WishlistService,
        private readonly deliveryCalc: DeliveryCalcService,
    ) {}

    // ─── Product catalog ──────────────────────────────────────────────────────

    async getProductCatalog(query: ProductListQueryDto, userId: string | null = null) {
        const {
            search,
            categoryId,
            brandIds,
            sellerId,
            minPrice,
            maxPrice,
            page = 1,
            limit = 20,
        } = query;

        const searchTerm = search?.trim() ?? '';

        // Default to relevance when searching, newest when browsing
        const sortBy = query.sortBy ?? (searchTerm ? MarketplaceSortBy.RELEVANCE : MarketplaceSortBy.NEWEST);

        const baseWhere: any = {
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
        };

        const andConditions: any[] = [];

        if (searchTerm) {
            andConditions.push(this.buildSearchCondition(searchTerm));
        }

        if (categoryId) {
            const categoryFilter = await this.buildCategoryFilter(categoryId);
            if (categoryFilter) andConditions.push(categoryFilter);
        }

        if (brandIds) {
            const ids = brandIds.split(',').map(s => s.trim()).filter(Boolean);
            if (ids.length > 0) baseWhere.brandId = { in: ids };
        }

        if (sellerId) baseWhere.sellerId = sellerId;

        const hasPriceFilter = minPrice !== undefined || maxPrice !== undefined;
        const now = new Date();

        let products: any[];
        let total: number;

        if (hasPriceFilter) {
            // Wholesale products store prices in a JSON priceTiers field that Prisma cannot
            // filter numerically, so they are fetched without a price WHERE clause and
            // filtered in-memory. Retail products use a DB-level effective-price OR condition
            // (base price OR active offer price) so expired offers never cause false positives.
            ({ products, total } = await this.runPriceFilteredCatalog(
                baseWhere, andConditions, minPrice, maxPrice, now, sortBy, page, limit, searchTerm,
            ));

            if (total === 0 && searchTerm) {
                const trigramIds = await this.trigramProductIds(searchTerm, 60);
                if (trigramIds.length > 0) {
                    const nonSearchConditions = andConditions.filter(c => !c.OR || !c.OR[0]?.title);
                    const trigramBaseWhere = { ...baseWhere, id: { in: trigramIds } };
                    ({ products, total } = await this.runPriceFilteredCatalog(
                        trigramBaseWhere, nonSearchConditions, minPrice, maxPrice, now, sortBy, page, limit, searchTerm,
                    ));
                }
            }
        } else {
            if (andConditions.length > 0) baseWhere.AND = andConditions;

            const needsMemorySort =
                sortBy === MarketplaceSortBy.PRICE_ASC ||
                sortBy === MarketplaceSortBy.PRICE_DESC ||
                sortBy === MarketplaceSortBy.RELEVANCE;

            ({ products, total } = await this.runCatalogQuery(baseWhere, needsMemorySort, sortBy, page, limit, searchTerm));

            // Pass 2: trigram fallback — only when a search term was provided but returned 0 results.
            // The text search condition is replaced by the trigram ID list; all other filters
            // (category, brand, seller) are preserved.
            if (total === 0 && searchTerm) {
                const trigramIds = await this.trigramProductIds(searchTerm, 60);
                if (trigramIds.length > 0) {
                    const nonSearchConditions = andConditions.filter(c => !c.OR || !c.OR[0]?.title);
                    const trigramWhere: any = { ...baseWhere, id: { in: trigramIds } };
                    if (nonSearchConditions.length > 0) trigramWhere.AND = nonSearchConditions;
                    else delete trigramWhere.AND;
                    ({ products, total } = await this.runCatalogQuery(trigramWhere, needsMemorySort, sortBy, page, limit, searchTerm));
                }
            }
        }

        const totalPages = Math.ceil(total / limit);

        await this.offerCleanup.runForList(products);

        const wishlistedIds = userId
            ? await this.wishlistService.getWishlistedProductIds(userId)
            : new Set<string>();

        return {
            data: products.map(p => ({
                ...mapToListItem(p),
                isWishlisted: wishlistedIds.has(p.id),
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

    private buildSearchCondition(term: string) {
        return {
            OR: [
                { title: { contains: term, mode: 'insensitive' } },
                { titleLower: { contains: term.toLowerCase() } },
                { searchKeywords: { hasSome: [term.toLowerCase()] } },
                { brand: { name: { contains: term, mode: 'insensitive' } } },
            ],
        };
    }

    private async trigramProductIds(term: string, limit: number): Promise<string[]> {
        const lower = term.toLowerCase();
        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM products
            WHERE status = 'APPROVED' AND availability = true
              AND word_similarity(${lower}, LOWER(title)) > 0.2
            ORDER BY word_similarity(${lower}, LOWER(title)) DESC
            LIMIT ${limit}
        `;
        return rows.map(r => r.id);
    }

    private async runCatalogQuery(
        where: any,
        needsMemorySort: boolean,
        sortBy: MarketplaceSortBy,
        page: number,
        limit: number,
        searchTerm?: string,
    ): Promise<{ products: any[]; total: number }> {
        let products: any[];
        let total: number;

        if (needsMemorySort) {
            [products, total] = await Promise.all([
                this.prisma.product.findMany({ where, include: PRODUCT_LIST_INCLUDE }),
                this.prisma.product.count({ where }),
            ]);

            if (sortBy === MarketplaceSortBy.RELEVANCE && searchTerm) {
                products.sort((a, b) => {
                    const diff = this.scoreRelevance(b.title, searchTerm) - this.scoreRelevance(a.title, searchTerm);
                    return diff !== 0 ? diff : b.viewCount - a.viewCount;
                });
            } else {
                products.sort((a, b) => {
                    const pa = getDisplayPrice(a);
                    const pb = getDisplayPrice(b);
                    return sortBy === MarketplaceSortBy.PRICE_ASC ? pa - pb : pb - pa;
                });
            }

            products = products.slice((page - 1) * limit, page * limit);
        } else {
            const orderBy: any =
                sortBy === MarketplaceSortBy.POPULAR
                    ? { viewCount: 'desc' }
                    : { publishedAt: 'desc' };

            [products, total] = await Promise.all([
                this.prisma.product.findMany({
                    where,
                    include: PRODUCT_LIST_INCLUDE,
                    orderBy,
                    skip: (page - 1) * limit,
                    take: limit,
                }),
                this.prisma.product.count({ where }),
            ]);
        }

        return { products, total };
    }

    private async runPriceFilteredCatalog(
        baseWhere: any,
        andConditions: any[],
        minPrice: number | undefined,
        maxPrice: number | undefined,
        now: Date,
        sortBy: MarketplaceSortBy,
        page: number,
        limit: number,
        searchTerm: string,
    ): Promise<{ products: any[]; total: number }> {
        const priceFilter: any = {};
        if (minPrice !== undefined) priceFilter.gte = minPrice;
        if (maxPrice !== undefined) priceFilter.lte = maxPrice;

        const offerActiveGuard = [
            { OR: [{ offerValidFrom: null }, { offerValidFrom: { lte: now } }] },
            { OR: [{ offerValidTo: null }, { offerValidTo: { gte: now } }] },
        ];

        // Retail: DB-level effective price — base price OR active offer price in range.
        const retailPriceCondition = {
            OR: [
                {
                    productType: ProductType.SINGLE,
                    singleProduct: {
                        OR: [
                            { price: priceFilter },
                            { hasOfferPrice: true, offerPrice: priceFilter, AND: offerActiveGuard },
                        ],
                    },
                },
                {
                    productType: ProductType.VARIABLE,
                    variableProduct: {
                        variants: {
                            some: {
                                isEnabled: true,
                                OR: [
                                    { price: priceFilter },
                                    { offerPrice: priceFilter, AND: offerActiveGuard },
                                ],
                            },
                        },
                    },
                },
            ],
        };

        const retailWhere: any = { ...baseWhere };
        retailWhere.AND = andConditions.length > 0
            ? [...andConditions, retailPriceCondition]
            : [retailPriceCondition];

        // Wholesale: pass all other filters but no price WHERE (priceTiers is JSON).
        const wholesaleWhere: any = {
            ...baseWhere,
            productType: { in: [ProductType.WHOLESALE_SINGLE, ProductType.WHOLESALE_VARIABLE] },
        };
        if (andConditions.length > 0) wholesaleWhere.AND = andConditions;

        const [retailProducts, allWholesale] = await Promise.all([
            this.prisma.product.findMany({ where: retailWhere, include: PRODUCT_LIST_INCLUDE }),
            this.prisma.product.findMany({ where: wholesaleWhere, include: PRODUCT_LIST_INCLUDE }),
        ]);

        // Filter wholesale by effective carton or unit price in-memory.
        const filteredWholesale = allWholesale.filter(p => {
            const tp = (p as any).wholesaleSingleProduct ?? (p as any).wholesaleVariableProduct;
            if (!tp) return false;
            const tiers: any[] = Array.isArray(tp.priceTiers) ? tp.priceTiers : [];
            const isCarton = CARTON_DISCOUNT_TYPES.includes(tp.discountType);
            return tiers.some(tier => {
                const price = Number(
                    isCarton
                        ? (tier.finalCartonPrice ?? tier.cartonPrice ?? 0)
                        : (tier.finalUnitPrice ?? tier.unitPrice ?? 0),
                );
                if (minPrice !== undefined && price < minPrice) return false;
                if (maxPrice !== undefined && price > maxPrice) return false;
                return true;
            });
        });

        let all = [...retailProducts, ...filteredWholesale];

        // Sort the merged set in-memory (full dataset is in memory at this point).
        if (sortBy === MarketplaceSortBy.RELEVANCE && searchTerm) {
            all.sort((a, b) => {
                const diff = this.scoreRelevance(b.title, searchTerm) - this.scoreRelevance(a.title, searchTerm);
                return diff !== 0 ? diff : b.viewCount - a.viewCount;
            });
        } else if (sortBy === MarketplaceSortBy.PRICE_ASC) {
            all.sort((a, b) => getDisplayPrice(a) - getDisplayPrice(b));
        } else if (sortBy === MarketplaceSortBy.PRICE_DESC) {
            all.sort((a, b) => getDisplayPrice(b) - getDisplayPrice(a));
        } else if (sortBy === MarketplaceSortBy.POPULAR) {
            all.sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0));
        } else {
            // NEWEST (default)
            all.sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0));
        }

        const total = all.length;
        const products = all.slice((page - 1) * limit, page * limit);
        return { products, total };
    }

    private scoreRelevance(title: string, term: string): number {
        const t = title.toLowerCase();
        const s = term.toLowerCase();
        if (t === s) return 4;
        if (t.startsWith(s)) return 3;
        if (t.includes(s)) return 2;
        return 1;
    }

    // ─── Product detail ───────────────────────────────────────────────────────

    async getProductDetail(id: string, userId: string | null = null): Promise<ProductDetailDto> {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId: id }, { id }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            include: PRODUCT_DETAIL_INCLUDE,
        });

        if (!product) throw new NotFoundException(`Product not found: ${id}`);

        await this.offerCleanup.runForProduct(product as any);

        let isWishlisted = false;
        let defaultAddress: any = null;
        if (userId) {
            [isWishlisted, defaultAddress] = await Promise.all([
                this.wishlistService.isWishlisted(userId, product.id),
                this.prisma.userAddress.findFirst({
                    where: { userId, isDefault: true },
                    include: {
                        country: { select: { id: true, name: true, code: true, phoneCode: true, flagEmoji: true } },
                        province: { select: { id: true, name: true, code: true } },
                        district: { select: { id: true, name: true, code: true } },
                        city: { select: { id: true, name: true } },
                    },
                }),
            ]);
        }

        const returnPolicy = this.buildReturnPolicy(product.categoryLevel3?.returnConditionCode ?? null);
        const delivery = this.buildDeliveryInfo(product, defaultAddress);

        return this.mapToProductDetail(product, isWishlisted, returnPolicy, delivery);
    }

    // ─── Return policy + delivery builders ────────────────────────────────────

    private buildReturnPolicy(code: string | null): ReturnPolicyDto {
        const cfg = getReturnConfig(code as any);
        return {
            conditionCode: cfg.code,
            returnable: cfg.returnable,
            tag: {
                type: cfg.tag.type,
                title: cfg.tag.title,
                description: cfg.tag.description,
            },
            conditionText: cfg.conditionText,
            returnWindowDays: RETURN_WINDOW_DAYS,
            validReturnReasons: cfg.validReturnReasons,
            exceptionNote: cfg.exceptionNote,
        };
    }

    private buildDeliveryInfo(product: any, defaultAddress: any): DeliveryInfoDto {
        const weightKg = this.resolveProductWeight(product);
        const codBasePrice = this.resolveCodBasePrice(product);

        return {
            deliverTo: defaultAddress ?? null,
            defaultLocation: this.deliveryCalc.defaultLocation,
            deliveryFee: this.deliveryCalc.computeDeliveryFee(weightKg),
            estimatedDelivery: this.deliveryCalc.computeEstimatedDelivery(),
            codAvailable: this.deliveryCalc.isCodAvailable(codBasePrice),
            isImported: product.isImported,
            importCountry: product.importCountry?.name ?? null,
        };
    }

    /**
     * Price the COD threshold is tested against. Uses the HIGHEST price a buyer could
     * pay (effective offer price when active, else regular) so codAvailable=true means
     * COD holds for every variant — never a false promise on an over-threshold variant.
     */
    private resolveCodBasePrice(product: any): number {
        const now = new Date();
        const effective = (price: number, offerPrice: any, from: any, to: any): number =>
            offerPrice != null && isOfferActive(from ?? null, to ?? null, now)
                ? Number(offerPrice)
                : Number(price);

        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                return sp ? effective(sp.price, sp.offerPrice, sp.offerValidFrom, sp.offerValidTo) : 0;
            }
            case ProductType.VARIABLE: {
                const variants = (product.variableProduct?.variants ?? []).filter((v: any) => v.isEnabled);
                if (variants.length === 0) return getDisplayPrice(product);
                return Math.max(
                    ...variants.map((v: any) =>
                        effective(v.price, v.offerPrice, v.offerValidFrom, v.offerValidTo),
                    ),
                );
            }
            // Wholesale prices come from tiers — use the resolved unit price
            case ProductType.WHOLESALE_SINGLE:
            case ProductType.WHOLESALE_VARIABLE:
            default:
                return getDisplayPrice(product);
        }
    }

    private resolveProductWeight(product: any): number {
        switch (product.productType as ProductType) {
            case ProductType.SINGLE:
                return Number(product.singleProduct?.packageWeight ?? 0);
            case ProductType.WHOLESALE_SINGLE:
                return Number(product.wholesaleSingleProduct?.packageWeight ?? 0);
            // VARIABLE / WHOLESALE_VARIABLE: per-variant weight not loaded here — use base weight
            default:
                return 0;
        }
    }

    // ─── Products by Level-3 category ID ─────────────────────────────────────

    async getProductsByCategoryId(categoryId: string, search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
            select: { id: true, name: true, slug: true, level: true, iconUrl: true, isActive: true },
        });

        if (!category || !category.isActive) {
            throw new NotFoundException(`Category not found: ${categoryId}`);
        }

        if (category.level !== 3) {
            throw new BadRequestException(
                `Category must be level 3. "${category.name}" is level ${category.level}.`,
            );
        }

        const where: any = {
            categoryLevel3Id: categoryId,
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
            ...(search ? this.buildSearchCondition(search) : {}),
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

        const wishlistedIds = userId
            ? await this.wishlistService.getWishlistedProductIds(userId)
            : new Set<string>();

        const totalPages = Math.ceil(total / limit);

        return {
            category: {
                id: category.id,
                name: category.name,
                slug: category.slug,
                iconUrl: category.iconUrl ?? null,
            },
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: wishlistedIds.has(p.id) })),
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

    // ─── Products by brand ID ─────────────────────────────────────────────────

    async getProductsByBrandId(brandId: string, search: string | undefined, page: number, limit: number, userId: string | null = null) {
        const brand = await this.prisma.brand.findUnique({
            where: { id: brandId },
            select: { id: true, name: true, logoUrl: true, isActive: true },
        });

        if (!brand || !brand.isActive) {
            throw new NotFoundException(`Brand not found: ${brandId}`);
        }

        const where: any = {
            brandId,
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
            ...(search ? this.buildSearchCondition(search) : {}),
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

        const wishlistedIds = userId
            ? await this.wishlistService.getWishlistedProductIds(userId)
            : new Set<string>();

        const totalPages = Math.ceil(total / limit);

        return {
            brand: {
                id: brand.id,
                name: brand.name,
                logoUrl: brand.logoUrl ?? null,
            },
            data: products.map(p => ({ ...mapToListItem(p), isWishlisted: wishlistedIds.has(p.id) })),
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

    // ─── Quick-add ────────────────────────────────────────────────────────────

    async getQuickAdd(id: string): Promise<QuickAddResponseDto> {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId: id }, { id }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            select: {
                id: true,
                productId: true,
                productType: true,
                title: true,
                hasSizeGuide: true,
                sizeGuideImage: { select: { s3Url: true } },
                images: {
                    include: { mediaFile: true },
                    orderBy: { sortOrder: 'asc' as const },
                },
                variableProduct: {
                    select: {
                        changeTitleWithVariant: true,
                        variantLevels: {
                            include: {
                                options: {
                                    include: {
                                        images: {
                                            include: { mediaFile: true },
                                            orderBy: { sortOrder: 'asc' as const },
                                        },
                                    },
                                    orderBy: { sortOrder: 'asc' as const },
                                },
                            },
                            orderBy: { sortOrder: 'asc' as const },
                        },
                        variants: {
                            select: {
                                id: true,
                                variantName: true,
                                customTitle: true,
                                level1Option: { select: { id: true, name: true } },
                                level2Option: { select: { id: true, name: true } },
                                level3Option: { select: { id: true, name: true } },
                                price: true,
                                offerPrice: true,
                                offerValidFrom: true,
                                offerValidTo: true,
                                discountPercentage: true,
                                stock: true,
                                isEnabled: true,
                                purchaseLimit: true,
                            },
                            orderBy: { createdAt: 'asc' as const },
                        },
                    },
                },
                wholesaleVariableProduct: {
                    select: {
                        discountType: true,
                        priceTiers: true,
                        minimumOrderQuantity: true,
                        variantLevels: {
                            include: {
                                options: {
                                    include: {
                                        images: {
                                            include: { mediaFile: true },
                                            orderBy: { sortOrder: 'asc' as const },
                                        },
                                    },
                                    orderBy: { sortOrder: 'asc' as const },
                                },
                            },
                            orderBy: { sortOrder: 'asc' as const },
                        },
                        variants: {
                            select: {
                                id: true,
                                variantName: true,
                                level1Option: { select: { id: true, name: true } },
                                level2Option: { select: { id: true, name: true } },
                                level3Option: { select: { id: true, name: true } },
                                availability: true,
                                stock: true,
                            },
                            orderBy: { createdAt: 'asc' as const },
                        },
                    },
                },
            },
        });

        if (!product) throw new NotFoundException(`Product not found: ${id}`);

        if (
            product.productType !== ProductType.VARIABLE &&
            product.productType !== ProductType.WHOLESALE_VARIABLE
        ) {
            throw new BadRequestException(
                `Quick-add is only available for variable products. This product is ${product.productType}.`,
            );
        }

        const images = (product.images ?? []).map((img: any) => ({
            url: img.mediaFile.s3Url,
            thumbnailUrl: img.mediaFile.thumbnailUrl ?? null,
            isPrimary: img.isPrimary,
            sortOrder: img.sortOrder,
        }));

        if (product.productType === ProductType.VARIABLE && product.variableProduct) {
            const vp = product.variableProduct;
            const now = new Date();
            return {
                id: product.id,
                productId: product.productId,
                productType: 'VARIABLE',
                title: product.title,
                changeTitleWithVariant: vp.changeTitleWithVariant ?? false,
                currency: 'LKR',
                hasSizeGuide: product.hasSizeGuide ?? false,
                sizeGuideImageUrl: (product as any).sizeGuideImage?.s3Url ?? null,
                images,
                variantLevels: this.mapQuickAddVariantLevels(vp.variantLevels ?? []),
                variants: (vp.variants ?? []).map((v: any) => {
                    const variantOfferActive =
                        v.offerPrice != null &&
                        isOfferActive(v.offerValidFrom ?? null, v.offerValidTo ?? null, now);
                    return {
                        id: v.id,
                        variantName: v.variantName,
                        customTitle: v.customTitle ?? null,
                        level1Option: v.level1Option ?? null,
                        level2Option: v.level2Option ?? null,
                        level3Option: v.level3Option ?? null,
                        price: Number(v.price),
                        offerPrice: variantOfferActive ? Number(v.offerPrice) : null,
                        discountPercentage: variantOfferActive ? (v.discountPercentage ?? null) : null,
                        stock: v.stock,
                        isEnabled: v.isEnabled,
                        purchaseLimit: v.purchaseLimit ?? null,
                    };
                }),
            } as VariableQuickAddDto;
        }

        const wvp = product.wholesaleVariableProduct!;
        return {
            id: product.id,
            productId: product.productId,
            productType: 'WHOLESALE_VARIABLE',
            title: product.title,
            currency: 'LKR',
            discountType: wvp.discountType,
            priceTiers: Array.isArray(wvp.priceTiers) ? wvp.priceTiers : [],
            minimumOrderQuantity: wvp.minimumOrderQuantity,
            hasSizeGuide: product.hasSizeGuide ?? false,
            sizeGuideImageUrl: (product as any).sizeGuideImage?.s3Url ?? null,
            images,
            variantLevels: this.mapQuickAddVariantLevels(wvp.variantLevels ?? []),
            variants: (wvp.variants ?? []).map((v: any) => ({
                id: v.id,
                variantName: v.variantName,
                level1Option: v.level1Option ?? null,
                level2Option: v.level2Option ?? null,
                level3Option: v.level3Option ?? null,
                availability: v.availability,
                stock: v.stock,
            })),
        } as WholesaleVariableQuickAddDto;
    }

    private mapQuickAddVariantLevels(levels: any[]) {
        return levels.map((level: any) => ({
            id: level.id,
            name: level.name,
            sortOrder: level.sortOrder,
            hasImages: level.hasImages,
            options: (level.options ?? []).map((opt: any) => ({
                id: opt.id,
                name: opt.name,
                sortOrder: opt.sortOrder,
                images: (opt.images ?? []).map((img: any) => ({
                    url: img.mediaFile.s3Url,
                    thumbnailUrl: img.mediaFile.thumbnailUrl ?? null,
                    isPrimary: img.isPrimary,
                    sortOrder: img.sortOrder,
                })),
            })),
        }));
    }

    // ─── Seller profile ───────────────────────────────────────────────────────

    async getSellerProfile(sellerId: string): Promise<SellerProfileDto> {
        const seller = await this.prisma.sellerAccount.findFirst({
            where: {
                OR: [{ id: sellerId }, { store: { storeId: sellerId } }],
            },
            include: { store: true },
        });

        if (!seller?.store) throw new NotFoundException(`Seller not found: ${sellerId}`);

        const [totalProducts, approvedProducts] = await Promise.all([
            this.prisma.product.count({ where: { sellerId: seller.id } }),
            this.prisma.product.count({
                where: { sellerId: seller.id, status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } } },
            }),
        ]);

        return this.mapToSellerProfile(seller, totalProducts, approvedProducts);
    }

    // ─── Seller products ──────────────────────────────────────────────────────

    async getSellerProducts(
        sellerId: string,
        search: string | undefined,
        page: number,
        limit: number,
        userId: string | null = null,
    ): Promise<SellerProductsResponseDto> {
        const seller = await this.prisma.sellerAccount.findFirst({
            where: {
                OR: [{ id: sellerId }, { store: { storeId: sellerId } }],
            },
            include: { store: true },
        });

        if (!seller?.store) throw new NotFoundException(`Seller not found: ${sellerId}`);

        const where: any = {
            sellerId: seller.id,
            status: ProductStatus.APPROVED,
            availability: true,
            seller: { store: { isHolidayMode: false } },
            ...(search ? this.buildSearchCondition(search) : {}),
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

        const [totalProducts, approvedProducts] = await Promise.all([
            this.prisma.product.count({ where: { sellerId: seller.id } }),
            this.prisma.product.count({ where }),
        ]);

        const totalPages = Math.ceil(total / limit);

        await this.offerCleanup.runForList(products);

        const wishlistedIds = userId
            ? await this.wishlistService.getWishlistedProductIds(userId)
            : new Set<string>();

        return {
            seller: this.mapToSellerProfile(seller, totalProducts, approvedProducts),
            products: products.map(p => ({ ...mapToListItem(p), isWishlisted: wishlistedIds.has(p.id) })),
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

    // ─── Related products ─────────────────────────────────────────────────────

    async getRelatedProducts(id: string, userId: string | null = null) {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId: id }, { id }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            select: { id: true, productId: true, categoryLevel3Id: true, brandId: true },
        });

        if (!product) throw new NotFoundException(`Product not found: ${id}`);

        const related = await this.prisma.product.findMany({
            where: {
                AND: [
                    { id: { not: product.id } },
                    { status: ProductStatus.APPROVED },
                    { availability: true },
                    { seller: { store: { isHolidayMode: false } } },
                    {
                        OR: [
                            { categoryLevel3Id: product.categoryLevel3Id },
                            { brandId: product.brandId ?? undefined },
                        ],
                    },
                ],
            },
            include: PRODUCT_LIST_INCLUDE,
            orderBy: { publishedAt: 'desc' },
            take: 12,
        });

        await this.offerCleanup.runForList(related);

        const wishlistedIds = userId
            ? await this.wishlistService.getWishlistedProductIds(userId)
            : new Set<string>();

        return {
            productId: product.productId,
            related: related.map(p => ({
                ...mapToListItem(p),
                isWishlisted: wishlistedIds.has(p.id),
                relationType:
                    p.categoryLevel3Id === product.categoryLevel3Id ? 'similar' : 'brand',
            })),
            total: related.length,
        };
    }

    // ─── Mapping: product detail ──────────────────────────────────────────────

    private mapToProductDetail(
        product: any,
        isWishlisted = false,
        returnPolicy: ReturnPolicyDto,
        delivery: DeliveryInfoDto,
    ): ProductDetailDto {
        const videoUrl = resolveVideoUrl(
            product.videoType,
            product.videoUrl,
            product.videoFile?.s3Url,
        );

        return {
            id: product.id,
            productId: product.productId,
            productType: product.productType,
            title: product.title,
            slug: product.slug,
            condition: product.condition,
            highlights: product.highlights ?? [],
            specifications: product.specifications ?? null,
            overview: product.overview,
            whatInBox: product.whatInBox ?? null,
            freeItems: product.freeItems ?? null,
            warranty: {
                type: product.warrantyType,
                period: product.warrantyPeriod ?? null,
                unit: product.warrantyUnit ?? null,
                policy: product.warrantyPolicy ?? null,
            },
            hasSizeGuide: product.hasSizeGuide,
            sizeGuideImageUrl: product.sizeGuideImage?.s3Url ?? null,
            videoType: (product.videoType as 'YOUTUBE' | 'UPLOAD' | null) ?? null,
            videoUrl,
            images: (product.images ?? []).map((img: any) => ({
                url: img.mediaFile.s3Url,
                thumbnailUrl: img.mediaFile.thumbnailUrl ?? null,
                isPrimary: img.isPrimary,
                sortOrder: img.sortOrder,
            })),
            category: this.mapCategory(product.categoryLevel3),
            brand: product.brand
                ? { id: product.brand.id, name: product.brand.name }
                : null,
            seller: product.seller?.store
                ? {
                      id: product.seller.id,
                      storeName: product.seller.store.storeName,
                      storeId: product.seller.store.storeId,
                      logo: product.seller.store.logo ?? null,
                      banner: product.seller.store.banner ?? null,
                      description: product.seller.store.description ?? null,
                      isHolidayMode: product.seller.store.isHolidayMode,
                      holidayModeEndDate: product.seller.store.holidayModeEndDate ?? null,
                      joinedAt: product.seller.store.createdAt,
                  }
                : null,
            shipping: {
                isImported: product.isImported,
                importCountry: product.importCountry?.name ?? null,
                estimatedShippingDays: product.estimatedShippingDays ?? null,
            },
            returnPolicy,
            delivery,
            availability: product.availability,
            currency: 'LKR',
            publishedAt: product.publishedAt,
            updatedAt: product.updatedAt,

            singleDetails:
                product.productType === ProductType.SINGLE && product.singleProduct
                    ? this.mapSingleDetails(product.singleProduct)
                    : null,
            variableDetails:
                product.productType === ProductType.VARIABLE && product.variableProduct
                    ? this.mapVariableDetails(product.variableProduct)
                    : null,
            wholesaleSingleDetails:
                product.productType === ProductType.WHOLESALE_SINGLE &&
                product.wholesaleSingleProduct
                    ? this.mapWholesaleSingleDetails(product.wholesaleSingleProduct)
                    : null,
            wholesaleVariableDetails:
                product.productType === ProductType.WHOLESALE_VARIABLE &&
                product.wholesaleVariableProduct
                    ? this.mapWholesaleVariableDetails(product.wholesaleVariableProduct)
                    : null,
            isWishlisted,
        };
    }

    // ─── Type-specific detail mappers ─────────────────────────────────────────

    private mapSingleDetails(sp: any): SingleProductDetails {
        const now = new Date();
        const offerActive =
            sp.hasOfferPrice &&
            sp.offerPrice != null &&
            isOfferActive(sp.offerValidFrom ?? null, sp.offerValidTo ?? null, now);

        return {
            price: Number(sp.price),
            hasOfferPrice: offerActive,
            offerPrice: offerActive ? Number(sp.offerPrice) : null,
            offerValidFrom: offerActive ? (sp.offerValidFrom ?? null) : null,
            offerValidTo: offerActive ? (sp.offerValidTo ?? null) : null,
            discountPercentage: offerActive ? (sp.discountPercentage ?? null) : null,
            stock: sp.stock,
            hasPurchaseLimit: sp.hasPurchaseLimit,
            purchaseLimit: sp.purchaseLimit ?? null,
            hasSellerSku: sp.hasSellerSku,
            sellerSku: sp.sellerSku ?? null,
            packageWeight: Number(sp.packageWeight),
            packageLength: Number(sp.packageLength),
            packageWidth: Number(sp.packageWidth),
            packageHeight: Number(sp.packageHeight),
            volumetricWeight:
                sp.volumetricWeight != null ? Number(sp.volumetricWeight) : null,
        };
    }

    private mapVariableDetails(vp: any): VariableProductDetails {
        const now = new Date();
        const enabledVariants = (vp.variants ?? []).filter((v: any) => v.isEnabled);
        const prices = enabledVariants.map((v: any) => Number(v.price));
        const offerPrices = enabledVariants
            .filter((v: any) =>
                v.offerPrice != null &&
                isOfferActive(v.offerValidFrom ?? null, v.offerValidTo ?? null, now),
            )
            .map((v: any) => Number(v.offerPrice));
        const totalStock = enabledVariants.reduce(
            (sum: number, v: any) => sum + v.stock,
            0,
        );

        return {
            changeTitleWithVariant: vp.changeTitleWithVariant ?? false,
            priceRange:
                prices.length > 0
                    ? { min: Math.min(...prices), max: Math.max(...prices) }
                    : null,
            offerPriceRange:
                offerPrices.length > 0
                    ? { min: Math.min(...offerPrices), max: Math.max(...offerPrices) }
                    : null,
            totalStock,
            totalVariants: (vp.variants ?? []).length,
            enabledVariants: enabledVariants.length,
            variantLevels: this.mapVariantLevels(vp.variantLevels ?? []),
            variants: (vp.variants ?? []).map((v: any) => {
                const variantOfferActive =
                    v.offerPrice != null &&
                    isOfferActive(v.offerValidFrom ?? null, v.offerValidTo ?? null, now);
                return {
                    id: v.id,
                    variantName: v.variantName,
                    variantSlug: v.variantSlug ?? null,
                    customTitle: v.customTitle ?? null,
                    level1Option: v.level1Option
                        ? { id: v.level1Option.id, name: v.level1Option.name }
                        : null,
                    level2Option: v.level2Option
                        ? { id: v.level2Option.id, name: v.level2Option.name }
                        : null,
                    level3Option: v.level3Option
                        ? { id: v.level3Option.id, name: v.level3Option.name }
                        : null,
                    price: Number(v.price),
                    offerPrice: variantOfferActive ? Number(v.offerPrice) : null,
                    discountPercentage: variantOfferActive ? (v.discountPercentage ?? null) : null,
                    stock: v.stock,
                    isEnabled: v.isEnabled,
                    purchaseLimit: v.purchaseLimit ?? null,
                    sellerSku: v.sellerSku ?? null,
                    packageWeight: Number(v.packageWeight),
                    packageLength: Number(v.packageLength),
                    packageWidth: Number(v.packageWidth),
                    packageHeight: Number(v.packageHeight),
                    volumetricWeight:
                        v.volumetricWeight != null ? Number(v.volumetricWeight) : null,
                    hasCustomInfo: v.hasCustomInfo,
                    customHighlights: v.hasCustomInfo ? (v.customHighlights ?? null) : null,
                    customSpecifications: v.hasCustomInfo
                        ? (v.customSpecifications ?? null)
                        : null,
                    customOverview: v.hasCustomInfo ? (v.customOverview ?? null) : null,
                    customWhatInBox: v.hasCustomInfo ? (v.customWhatInBox ?? null) : null,
                    customFreeItems: v.hasCustomInfo ? (v.customFreeItems ?? null) : null,
                    customWarranty:
                        v.hasCustomInfo && v.customWarrantyType
                            ? {
                                  type: v.customWarrantyType,
                                  period: v.customWarrantyPeriod ?? null,
                                  unit: v.customWarrantyUnit ?? null,
                                  policy: v.customWarrantyPolicy ?? null,
                              }
                            : null,
                };
            }),
        };
    }

    private mapWholesaleSingleDetails(wsp: any): WholesaleSingleDetails {
        return {
            discountType: wsp.discountType,
            priceTiers: Array.isArray(wsp.priceTiers) ? wsp.priceTiers : [],
            minimumOrderQuantity: wsp.minimumOrderQuantity,
            stock: wsp.stock,
            hasSellerSku: wsp.hasSellerSku,
            sellerSku: wsp.sellerSku ?? null,
            packageWeight: Number(wsp.packageWeight),
            packageLength: Number(wsp.packageLength),
            packageWidth: Number(wsp.packageWidth),
            packageHeight: Number(wsp.packageHeight),
            volumetricWeight:
                wsp.volumetricWeight != null ? Number(wsp.volumetricWeight) : null,
        };
    }

    private mapWholesaleVariableDetails(wvp: any): WholesaleVariableDetails {
        const variants = wvp.variants ?? [];
        const totalStock = variants.reduce((sum: number, v: any) => sum + v.stock, 0);

        return {
            discountType: wvp.discountType,
            priceTiers: Array.isArray(wvp.priceTiers) ? wvp.priceTiers : [],
            minimumOrderQuantity: wvp.minimumOrderQuantity,
            variantLevels: this.mapVariantLevels(wvp.variantLevels ?? []),
            variants: variants.map((v: any) => ({
                id: v.id,
                variantName: v.variantName,
                variantSlug: v.variantSlug ?? null,
                level1Option: v.level1Option
                    ? { id: v.level1Option.id, name: v.level1Option.name }
                    : null,
                level2Option: v.level2Option
                    ? { id: v.level2Option.id, name: v.level2Option.name }
                    : null,
                level3Option: v.level3Option
                    ? { id: v.level3Option.id, name: v.level3Option.name }
                    : null,
                availability: v.availability,
                stock: v.stock,
                hasSellerSku: v.hasSellerSku,
                sellerSku: v.sellerSku ?? null,
                packageWeight: Number(v.packageWeight),
                packageLength: Number(v.packageLength),
                packageWidth: Number(v.packageWidth),
                packageHeight: Number(v.packageHeight),
                volumetricWeight:
                    v.volumetricWeight != null ? Number(v.volumetricWeight) : null,
            })),
            totalVariants: variants.length,
            totalStock,
        };
    }

    // ─── Shared variant level mapper ──────────────────────────────────────────

    private mapVariantLevels(levels: any[]): VariantLevelItem[] {
        return levels.map(level => ({
            id: level.id,
            name: level.name,
            sortOrder: level.sortOrder,
            hasImages: level.hasImages,
            options: (level.options ?? []).map((opt: any) => ({
                id: opt.id,
                name: opt.name,
                sortOrder: opt.sortOrder,
                images: (opt.images ?? []).map((img: any) => ({
                    url: img.mediaFile.s3Url,
                    thumbnailUrl: img.mediaFile.thumbnailUrl ?? null,
                    isPrimary: img.isPrimary,
                    sortOrder: img.sortOrder,
                })),
                videoType: (opt.videoType as 'YOUTUBE' | 'UPLOAD' | null) ?? null,
                videoUrl: resolveVideoUrl(opt.videoType, opt.videoUrl, opt.videoFile?.s3Url),
            })),
        }));
    }

    // ─── Mapping: seller profile ──────────────────────────────────────────────

    private mapToSellerProfile(
        seller: any,
        totalProducts: number,
        approvedProducts: number,
    ): SellerProfileDto {
        const store = seller.store;
        return {
            id: seller.id,
            partnerId: seller.partnerId,
            storeName: store.storeName ?? null,
            storeId: store.storeId,
            description: store.description ?? null,
            logo: store.logo ?? null,
            banner: store.banner ?? null,
            isHolidayMode: store.isHolidayMode,
            holidayModeEndDate: store.holidayModeEndDate ?? null,
            totalProducts,
            approvedProducts,
            joinedAt: seller.createdAt,
        };
    }

    // ─── mapCategory (local copy for detail mapper) ───────────────────────────

    private mapCategory(categoryLevel3: any) {
        if (!categoryLevel3) return { level1: null, level2: null, level3: null };
        return {
            level1: categoryLevel3.parent?.parent
                ? { id: categoryLevel3.parent.parent.id, name: categoryLevel3.parent.parent.name }
                : null,
            level2: categoryLevel3.parent
                ? { id: categoryLevel3.parent.id, name: categoryLevel3.parent.name }
                : null,
            level3: { id: categoryLevel3.id, name: categoryLevel3.name },
        };
    }

    // ─── Category filter builder ──────────────────────────────────────────────

    private async buildCategoryFilter(categoryId: string): Promise<any> {
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
            select: { id: true, level: true },
        });
        if (!category) return null;

        if (category.level === 3) return { categoryLevel3Id: categoryId };

        if (category.level === 2) {
            const children = await this.prisma.category.findMany({
                where: { parentId: categoryId },
                select: { id: true },
            });
            return { categoryLevel3Id: { in: children.map(c => c.id) } };
        }

        if (category.level === 1) {
            const level2s = await this.prisma.category.findMany({
                where: { parentId: categoryId },
                select: { id: true },
            });
            const level3s = await this.prisma.category.findMany({
                where: { parentId: { in: level2s.map(c => c.id) } },
                select: { id: true },
            });
            return { categoryLevel3Id: { in: level3s.map(c => c.id) } };
        }

        return null;
    }

    private _unused = extractWholesaleUnitPrice;
}
