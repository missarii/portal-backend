import {
    Injectable,
    Logger,
    BadRequestException,
    NotFoundException,
    ForbiddenException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { ProductStockService } from '../../stock/product-stock.service';
import { CART_VALIDATION_QUEUE } from '../../../cart/processors/cart-validation.processor';
import { ProductType, ProductStatus, ProductVariantStatus, ChangedByType, ProductChangeType, WholesaleDiscountType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { PriceTierInputDto } from '../../wholesale-single-product/dto/price-tier.dto';
import { validateOfferDates } from '../../shared/offer-date.util';
import {
    SellerProductListQueryDto,
    SellerProductSortBy,
    SellerProductListItemDto,
    SellerProductListResponseDto,
    SellerProductStatusCountsDto,
    UpdatePriceDto,
    UpdateStockDto,
    UpdatePriceStockDto,
    PriceStockVariantItemDto,
} from '../dto';

// ─── Prisma include for list view (minimal — just enough for card display) ────

const LIST_INCLUDE = {
    singleProduct: {
        select: { price: true, offerPrice: true, stock: true, discountPercentage: true },
    },
    variableProduct: {
        select: {
            defaultPrice: true,
            variants: { select: { price: true, offerPrice: true, stock: true, isEnabled: true } },
            variantLevels: {
                where: { hasImages: true },
                take: 1,
                select: {
                    options: {
                        orderBy: { sortOrder: 'asc' as const },
                        take: 1,
                        select: {
                            images: {
                                take: 1,
                                select: {
                                    mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    wholesaleSingleProduct: {
        select: { priceTiers: true, discountType: true, stock: true },
    },
    wholesaleVariableProduct: {
        select: {
            priceTiers: true,
            discountType: true,
            variants: { select: { stock: true, availability: true } },
            variantLevels: {
                where: { hasImages: true },
                take: 1,
                select: {
                    options: {
                        orderBy: { sortOrder: 'asc' as const },
                        take: 1,
                        select: {
                            images: {
                                take: 1,
                                select: {
                                    mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    images: {
        where: { isPrimary: true },
        take: 1,
        include: {
            mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
        },
    },
    categoryLevel3: {
        select: {
            id: true,
            name: true,
            parent: {
                select: {
                    id: true,
                    name: true,
                    parent: { select: { id: true, name: true } },
                },
            },
        },
    },
    brand: { select: { name: true } },
    _count: {
        select: {
            wishlistItems: true,
            cartItems: { where: { isHidden: false } },
        },
    },
} as const;

// ─── Full detail include for GET /products/:id ─────────────────────────────

const DETAIL_INCLUDE = {
    singleProduct: true,

    variableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: {
                            images: {
                                include: {
                                    mediaFile: { select: { id: true, s3Url: true, thumbnailUrl: true } },
                                },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: { id: true, s3Url: true, thumbnailUrl: true } },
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
                                include: {
                                    mediaFile: { select: { id: true, s3Url: true, thumbnailUrl: true } },
                                },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: { id: true, s3Url: true, thumbnailUrl: true } },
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
        include: { mediaFile: { select: { id: true, s3Url: true, thumbnailUrl: true } } },
        orderBy: { sortOrder: 'asc' as const },
    },
    videoFile: { select: { id: true, s3Url: true } },
    sizeGuideImage: { select: { id: true, s3Url: true } },

    seller: {
        select: {
            id: true,
            partnerId: true,
            store: { select: { storeId: true, storeName: true } },
        },
    },
    categoryLevel3: {
        select: {
            id: true,
            name: true,
            slug: true,
            parent: {
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    parent: { select: { id: true, name: true, slug: true } },
                },
            },
        },
    },
    brand: { select: { id: true, name: true } },
    importCountry: { select: { id: true, name: true } },
} as const;

// ─── Include for duplicate (full deep copy) ────────────────────────────────

const DUPLICATE_INCLUDE = {
    singleProduct: true,
    variableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: { images: true },
                    },
                },
                orderBy: { sortOrder: 'asc' as const },
            },
            variants: true,
        },
    },
    wholesaleSingleProduct: true,
    wholesaleVariableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: { images: true },
                    },
                },
                orderBy: { sortOrder: 'asc' as const },
            },
            variants: true,
        },
    },
    images: true,
} as const;

@Injectable()
export class SellerProductsService {
    private readonly logger = new Logger(SellerProductsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly productStock: ProductStockService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    // ─── List Products ───────────────────────────────────────────────────────

    async listProducts(sellerId: string, query: SellerProductListQueryDto) {
        const {
            status,
            search,
            categoryId,
            brandIds,
            sortBy = SellerProductSortBy.DATE_CREATED_DESC,
            page = 1,
            limit = 20,
        } = query;

        // ── Build base filter (search + category + brand, NO status) ─────────────
        // baseWhere is used for tab counts so the badges reflect the filtered set.
        // The status filter is intentionally excluded — counts must span all statuses.
        const baseWhere: any = { sellerId };

        const andConditions: any[] = [];

        if (search?.trim()) {
            andConditions.push({
                OR: [
                    { title: { contains: search.trim(), mode: 'insensitive' } },
                    { productId: { contains: search.trim(), mode: 'insensitive' } },
                ],
            });
        }

        if (categoryId) {
            const categoryFilter = await this.buildCategoryFilter(categoryId);
            if (categoryFilter) andConditions.push(categoryFilter);
        }

        if (andConditions.length > 0) baseWhere.AND = andConditions;

        if (brandIds && brandIds.length > 0) {
            baseWhere.brandId = { in: brandIds };
        }

        // Tab counts — scoped to search/category/brand but never to the active status tab.
        const statusCounts = await this.getStatusCounts(baseWhere);

        // ── Apply status filter on top of baseWhere for the product list ─────────
        // UNDER_REVIEW covers both PENDING and UNDER_REVIEW (seller sees them as one tab).
        const where: any = { ...baseWhere };

        if (status === ProductStatus.UNDER_REVIEW) {
            where.status = { in: [ProductStatus.UNDER_REVIEW, ProductStatus.PENDING] };
        } else if (status) {
            where.status = status;
        }

        // Total count for current filter (includes status)
        const total = await this.prisma.product.count({ where });

        // VIEWS_DESC can be done in DB (viewCount is a column on Product).
        // SALES_DESC and LAST_SOLD_DESC need order stats from ShipmentItem → memory sort.
        const needsMemorySort = [
            SellerProductSortBy.PRICE_ASC,
            SellerProductSortBy.PRICE_DESC,
            SellerProductSortBy.STOCK_ASC,
            SellerProductSortBy.SALES_DESC,
            SellerProductSortBy.LAST_SOLD_DESC,
        ].includes(sortBy);

        let products: any[];
        let orderStatMap: Map<string, { count: number; lastAt: Date | null }>;

        if (needsMemorySort) {
            // Fetch ALL matching products so we can sort across the full set.
            products = await this.prisma.product.findMany({ where, include: LIST_INCLUDE });
            // Order stats needed before sorting for SALES_DESC / LAST_SOLD_DESC.
            orderStatMap = await this.batchOrderStats(products.map(p => p.id));
            products = this.sortInMemory(products, sortBy, orderStatMap);
            products = products.slice((page - 1) * limit, page * limit);
        } else {
            products = await this.prisma.product.findMany({
                where,
                include: LIST_INCLUDE,
                orderBy: this.buildDbOrderBy(sortBy),
                skip: (page - 1) * limit,
                take: limit,
            });
            // Order stats for the current page only.
            orderStatMap = await this.batchOrderStats(products.map(p => p.id));
        }

        const data = products.map((p) => this.mapToListItem(p, orderStatMap));
        return new SellerProductListResponseDto(data, total, page, limit, statusCounts);
    }

    // ─── Status Counts ───────────────────────────────────────────────────────

    private async getStatusCounts(baseWhere: any): Promise<SellerProductStatusCountsDto> {
        const counts = await this.prisma.product.groupBy({
            by: ['status'],
            where: baseWhere,
            _count: { _all: true },
        });

        const map: Record<string, number> = {};
        for (const row of counts) {
            map[row.status] = row._count._all;
        }

        const total = Object.values(map).reduce((s, v) => s + v, 0);

        return {
            all: total,
            active: map[ProductStatus.APPROVED] ?? 0,
            inactive: map[ProductStatus.INACTIVE] ?? 0,
            outOfStock: map[ProductStatus.OUT_OF_STOCK] ?? 0,
            underReview: (map[ProductStatus.UNDER_REVIEW] ?? 0) + (map[ProductStatus.PENDING] ?? 0),
            pending: map[ProductStatus.PENDING] ?? 0,
            draft: map[ProductStatus.DRAFT] ?? 0,
            rejected: map[ProductStatus.REJECTED] ?? 0,
            deleted: map[ProductStatus.DELETED] ?? 0,
            violation: map[ProductStatus.VIOLATION] ?? 0,
        };
    }

    // ─── Get Product Detail ──────────────────────────────────────────────────

    async getProductDetail(sellerId: string, id: string) {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ id }, { productId: id }],
                sellerId,
            },
            include: DETAIL_INCLUDE,
        });

        if (!product) throw new NotFoundException('Product not found');

        // Normalize PENDING → UNDER_REVIEW: sellers see both as "Under Review"
        const status = product.status === ProductStatus.PENDING
            ? ProductStatus.UNDER_REVIEW
            : product.status;

        const fieldDecisions = await this.enrichFieldDecisionsWithLabels(product.fieldDecisions);

        // Normalize brand: always return a single brand object regardless of pending state
        const brand = product.isBrandPending
            ? { id: null, name: product.pendingBrandName, isPending: true }
            : product.brand
                ? { id: product.brand.id, name: product.brand.name, isPending: false }
                : null;

        return { success: true, data: { ...product, status, fieldDecisions, brand } };
    }

    private async enrichFieldDecisionsWithLabels(fieldDecisions: any): Promise<any> {
        if (!fieldDecisions || typeof fieldDecisions !== 'object') return fieldDecisions;

        const ids = new Set<string>();
        this.collectRejectionIds(fieldDecisions, ids);

        if (ids.size === 0) return fieldDecisions;

        const reasons = await this.prisma.productRejectionReason.findMany({
            where: { id: { in: [...ids] } },
            select: { id: true, label: true },
        });
        const labelMap = new Map(reasons.map((r) => [r.id, r.label]));

        return this.injectRejectionLabels(fieldDecisions, labelMap);
    }

    private collectRejectionIds(obj: any, ids: Set<string>): void {
        if (!obj || typeof obj !== 'object') return;
        if (Array.isArray(obj)) {
            for (const item of obj) this.collectRejectionIds(item, ids);
            return;
        }
        if (Array.isArray(obj.rejectionReasonIds)) {
            for (const id of obj.rejectionReasonIds) ids.add(id);
        }
        for (const value of Object.values(obj)) this.collectRejectionIds(value, ids);
    }

    private injectRejectionLabels(obj: any, labelMap: Map<string, string>): any {
        if (!obj || typeof obj !== 'object') return obj;
        if (Array.isArray(obj)) return obj.map((item) => this.injectRejectionLabels(item, labelMap));

        const result: any = {};
        for (const [key, value] of Object.entries(obj)) {
            result[key] = this.injectRejectionLabels(value, labelMap);
            if (key === 'rejectionReasonIds' && Array.isArray(value)) {
                result.rejectionReasonLabels = (value as string[]).map((rid) => labelMap.get(rid) ?? rid);
            }
        }
        return result;
    }

    // ─── Delete (soft) ───────────────────────────────────────────────────────

    async deleteProduct(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        if (product.status === ProductStatus.DELETED) {
            throw new BadRequestException('Product is already deleted');
        }
        if (product.status === ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException('Cannot delete a product that is currently under admin review');
        }

        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id: product.id },
                data: { status: ProductStatus.DELETED },
            });
            await this.logVersionTx(tx, product.id, sellerId, ProductChangeType.DELETED,
                'Seller deleted product', { status: ProductStatus.DELETED });
        });

        await this.cartValidationQueue.add('product-hard-remove', { productId: product.id });

        return { success: true, message: 'Product deleted successfully' };
    }

    // ─── Permanent Delete ─────────────────────────────────────────────────────

    async permanentDeleteProduct(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        if (product.status !== ProductStatus.DELETED) {
            throw new BadRequestException(
                'Product must be soft-deleted before it can be permanently removed',
            );
        }

        await this.prisma.$transaction(async (tx) => {
            // Null out Restrict-constrained FK fields first — otherwise the DB
            // will reject the delete due to onDelete: Restrict on these relations.
            await tx.product.update({
                where: { id: product.id },
                data: {
                    categoryLevel1Id: null,
                    categoryLevel2Id: null,
                    categoryLevel3Id: null,
                    brandId: null,
                    importCountryId: null,
                },
            });

            // Hard delete — all related records (variants, images, cart items,
            // wishlist items, version history, etc.) cascade automatically.
            await tx.product.delete({ where: { id: product.id } });
        });

        this.logger.log(
            `Product permanently deleted — productId: ${product.productId ?? product.id}, sellerId: ${sellerId}`,
        );

        return { success: true, message: 'Product permanently deleted' };
    }

    // ─── Restore ─────────────────────────────────────────────────────────────

    async restoreProduct(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        if (product.status !== ProductStatus.DELETED) {
            throw new BadRequestException('Only deleted products can be restored');
        }

        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id: product.id },
                data: { status: ProductStatus.DRAFT },
            });
            await this.logVersionTx(tx, product.id, sellerId, ProductChangeType.RESTORED,
                'Seller restored product to draft', { status: ProductStatus.DRAFT });
        });

        return { success: true, message: 'Product restored as draft successfully' };
    }

    // ─── Toggle Availability (Active ↔ Inactive) ─────────────────────────────

    async toggleAvailability(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        if (product.status !== ProductStatus.APPROVED && product.status !== ProductStatus.INACTIVE) {
            throw new BadRequestException(
                'Only approved (active) or inactive products can have availability toggled',
            );
        }

        const isActive = product.status === ProductStatus.APPROVED;
        const newStatus = isActive ? ProductStatus.INACTIVE : ProductStatus.APPROVED;
        const newAvailability = !isActive;
        const changeType = isActive ? ProductChangeType.INACTIVATED : ProductChangeType.ACTIVATED;

        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id: product.id },
                data: { status: newStatus, availability: newAvailability },
            });
            await this.logVersionTx(tx, product.id, sellerId, changeType,
                isActive ? 'Seller deactivated product' : 'Seller activated product',
                { status: newStatus, availability: newAvailability });
        });

        if (isActive) {
            await this.cartValidationQueue.add('product-unavailable', { productId: product.id });
        } else {
            await this.cartValidationQueue.add('product-available', { productId: product.id });
        }

        return {
            success: true,
            message: isActive ? 'Product deactivated successfully' : 'Product activated successfully',
            data: { status: newStatus, availability: newAvailability },
        };
    }

    // ─── Resubmit ────────────────────────────────────────────────────────────

    async resubmitProduct(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        if (product.status !== ProductStatus.REJECTED && product.status !== ProductStatus.VIOLATION) {
            throw new BadRequestException(
                'Only rejected or violated products can be resubmitted for review',
            );
        }

        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id: product.id },
                data: {
                    status: ProductStatus.PENDING,
                    submittedAt: new Date(),
                    // Clear previous review data so admin starts fresh
                    rejectionReasons: [],
                    rejectionCustomReason: null,
                    fieldDecisions: null,
                    reviewedBy: null,
                    reviewedAt: null,
                    reviewNotes: null,
                    claimedBy: null,
                    claimedAt: null,
                },
            });
            await this.logVersionTx(tx, product.id, sellerId, ProductChangeType.RESUBMITTED,
                'Seller resubmitted product for admin review', { status: ProductStatus.PENDING });
        });

        return { success: true, message: 'Product resubmitted for review successfully' };
    }

    // ─── Duplicate ───────────────────────────────────────────────────────────

    async duplicateProduct(sellerId: string, id: string) {
        const original = await this.prisma.product.findFirst({
            where: {
                OR: [{ id }, { productId: id }],
                sellerId,
            },
            include: DUPLICATE_INCLUDE,
        });

        if (!original) throw new NotFoundException('Product not found');

        if (original.status === ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException('Cannot duplicate a product that is currently under admin review');
        }

        const newProduct = await this.prisma.$transaction(async (tx) => {
            // Create new base product (DRAFT, no productId)
            const base = await tx.product.create({
                data: {
                    productId: null,
                    productType: original.productType,
                    title: `Copy of ${original.title}`,
                    titleLower: `copy of ${(original.titleLower || original.title).toLowerCase()}`,
                    slug: null,
                    categoryLevel3Id: original.categoryLevel3Id,
                    categoryLevel1Id: original.categoryLevel1Id,
                    categoryLevel2Id: original.categoryLevel2Id,
                    brandId: original.brandId,
                    brandName: original.brandName,
                    isBrandPending: original.isBrandPending,
                    pendingBrandName: original.pendingBrandName,
                    condition: original.condition,
                    videoUrl: original.videoUrl,
                    videoType: original.videoType,
                    videoFileId: original.videoFileId,
                    hasSizeGuide: original.hasSizeGuide,
                    sizeGuideImageId: original.sizeGuideImageId,
                    highlights: original.highlights,
                    specifications: original.specifications ?? undefined,
                    overview: original.overview,
                    whatInBox: original.whatInBox ?? undefined,
                    freeItems: original.freeItems ?? undefined,
                    isImported: original.isImported,
                    importCountryId: original.importCountryId,
                    estimatedShippingDays: original.estimatedShippingDays,
                    warrantyType: original.warrantyType,
                    warrantyPeriod: original.warrantyPeriod,
                    warrantyUnit: original.warrantyUnit,
                    warrantyPolicy: original.warrantyPolicy,
                    status: ProductStatus.DRAFT,
                    availability: true,
                    sellerId: original.sellerId,
                    storeId: original.storeId,
                    metaTitle: original.metaTitle,
                    metaDescription: original.metaDescription,
                    searchKeywords: original.searchKeywords,
                    rejectionReasons: [],
                },
            });

            // Copy product images
            if (original.images.length > 0) {
                const imageMediaFileIds = original.images.map((img) => img.mediaFileId);
                await tx.productImage.createMany({
                    data: original.images.map((img) => ({
                        productId: base.id,
                        mediaFileId: img.mediaFileId,
                        sortOrder: img.sortOrder,
                        isPrimary: img.isPrimary,
                    })),
                });
                await tx.mediaFile.updateMany({
                    where: { id: { in: imageMediaFileIds } },
                    data: { usageCount: { increment: 1 }, isUsedInProducts: true },
                });
            }

            // Copy type-specific data
            switch (original.productType) {
                case ProductType.SINGLE: {
                    const sp = original.singleProduct!;
                    await tx.singleProduct.create({
                        data: {
                            productId: base.id,
                            price: sp.price,
                            hasOfferPrice: sp.hasOfferPrice,
                            offerPrice: sp.offerPrice,
                            offerValidFrom: sp.offerValidFrom,
                            offerValidTo: sp.offerValidTo,
                            stock: sp.stock,
                            lowStockThreshold: sp.lowStockThreshold,
                            hasPurchaseLimit: sp.hasPurchaseLimit,
                            purchaseLimit: sp.purchaseLimit,
                            hasSellerSku: sp.hasSellerSku,
                            sellerSku: sp.sellerSku,
                            packageWeight: sp.packageWeight,
                            packageLength: sp.packageLength,
                            packageWidth: sp.packageWidth,
                            packageHeight: sp.packageHeight,
                            volumetricWeight: sp.volumetricWeight,
                            discountPercentage: sp.discountPercentage,
                        },
                    });
                    break;
                }

                case ProductType.VARIABLE: {
                    const vp = original.variableProduct!;
                    const newVP = await tx.variableProduct.create({
                        data: {
                            productId: base.id,
                            changeTitleWithVariant: vp.changeTitleWithVariant,
                            defaultPrice: vp.defaultPrice,
                            defaultOfferPrice: vp.defaultOfferPrice,
                            defaultOfferValidFrom: vp.defaultOfferValidFrom,
                            defaultOfferValidTo: vp.defaultOfferValidTo,
                            defaultStock: vp.defaultStock,
                            defaultPurchaseLimit: vp.defaultPurchaseLimit,
                            defaultSellerSku: vp.defaultSellerSku,
                            defaultPackageWeight: vp.defaultPackageWeight,
                            defaultPackageLength: vp.defaultPackageLength,
                            defaultPackageWidth: vp.defaultPackageWidth,
                            defaultPackageHeight: vp.defaultPackageHeight,
                            // imageBearingLevelId set after levels are created
                        },
                    });

                    // Map old level/option IDs → new IDs
                    const levelIdMap = new Map<string, string>();
                    const optionIdMap = new Map<string, string>();

                    for (const level of vp.variantLevels) {
                        const newLevel = await tx.variantLevel.create({
                            data: {
                                variableProductId: newVP.id,
                                name: level.name,
                                sortOrder: level.sortOrder,
                                hasImages: level.hasImages,
                            },
                        });
                        levelIdMap.set(level.id, newLevel.id);

                        for (const option of level.options) {
                            const newOption = await tx.variantOption.create({
                                data: {
                                    variantLevelId: newLevel.id,
                                    name: option.name,
                                    sortOrder: option.sortOrder,
                                    videoType: option.videoType,
                                    videoUrl: option.videoUrl,
                                    videoFileId: option.videoFileId,
                                },
                            });
                            optionIdMap.set(option.id, newOption.id);

                            if (option.images.length > 0) {
                                await tx.variantOptionImage.createMany({
                                    data: option.images.map((img: any) => ({
                                        variantOptionId: newOption.id,
                                        mediaFileId: img.mediaFileId,
                                        sortOrder: img.sortOrder,
                                        isPrimary: img.isPrimary,
                                    })),
                                });
                                await tx.mediaFile.updateMany({
                                    where: { id: { in: option.images.map((i: any) => i.mediaFileId) } },
                                    data: { usageCount: { increment: 1 }, isUsedInProducts: true },
                                });
                            }
                        }
                    }

                    // Update imageBearingLevelId to the new level ID
                    if (vp.imageBearingLevelId) {
                        const newLvlId = levelIdMap.get(vp.imageBearingLevelId);
                        if (newLvlId) {
                            await tx.variableProduct.update({
                                where: { id: newVP.id },
                                data: { imageBearingLevelId: newLvlId },
                            });
                        }
                    }

                    // Copy variants using mapped option IDs
                    for (const variant of vp.variants) {
                        await tx.productVariant.create({
                            data: {
                                variableProductId: newVP.id,
                                level1OptionId: variant.level1OptionId
                                    ? (optionIdMap.get(variant.level1OptionId) ?? null)
                                    : null,
                                level2OptionId: variant.level2OptionId
                                    ? (optionIdMap.get(variant.level2OptionId) ?? null)
                                    : null,
                                level3OptionId: variant.level3OptionId
                                    ? (optionIdMap.get(variant.level3OptionId) ?? null)
                                    : null,
                                variantName: variant.variantName,
                                customTitle: variant.customTitle,
                                price: variant.price,
                                offerPrice: variant.offerPrice,
                                offerValidFrom: variant.offerValidFrom,
                                offerValidTo: variant.offerValidTo,
                                stock: variant.stock,
                                lowStockThreshold: variant.lowStockThreshold,
                                purchaseLimit: variant.purchaseLimit,
                                sellerSku: variant.sellerSku,
                                packageWeight: variant.packageWeight,
                                packageLength: variant.packageLength,
                                packageWidth: variant.packageWidth,
                                packageHeight: variant.packageHeight,
                                volumetricWeight: variant.volumetricWeight,
                                discountPercentage: variant.discountPercentage,
                                customHighlights: variant.customHighlights,
                                customSpecifications: variant.customSpecifications ?? undefined,
                                customOverview: variant.customOverview,
                                customWhatInBox: variant.customWhatInBox ?? undefined,
                                customFreeItems: variant.customFreeItems ?? undefined,
                                customWarrantyType: variant.customWarrantyType,
                                customWarrantyPeriod: variant.customWarrantyPeriod,
                                customWarrantyUnit: variant.customWarrantyUnit,
                                customWarrantyPolicy: variant.customWarrantyPolicy,
                                hasCustomInfo: variant.hasCustomInfo,
                                isEnabled: variant.isEnabled,
                            },
                        });
                    }
                    break;
                }

                case ProductType.WHOLESALE_SINGLE: {
                    const wsp = original.wholesaleSingleProduct!;
                    await tx.wholesaleSingleProduct.create({
                        data: {
                            productId: base.id,
                            discountType: wsp.discountType,
                            priceTiers: wsp.priceTiers as any,
                            minimumOrderQuantity: wsp.minimumOrderQuantity,
                            stock: wsp.stock,
                            lowStockThreshold: wsp.lowStockThreshold,
                            hasSellerSku: wsp.hasSellerSku,
                            sellerSku: wsp.sellerSku,
                            packageWeight: wsp.packageWeight,
                            packageLength: wsp.packageLength,
                            packageWidth: wsp.packageWidth,
                            packageHeight: wsp.packageHeight,
                            volumetricWeight: wsp.volumetricWeight,
                        },
                    });
                    break;
                }

                case ProductType.WHOLESALE_VARIABLE: {
                    const wvp = original.wholesaleVariableProduct!;
                    const newWVP = await tx.wholesaleVariableProduct.create({
                        data: {
                            productId: base.id,
                            discountType: wvp.discountType,
                            priceTiers: wvp.priceTiers as any,
                            minimumOrderQuantity: wvp.minimumOrderQuantity,
                            defaultStock: wvp.defaultStock,
                            defaultHasSellerSku: wvp.defaultHasSellerSku,
                            defaultSellerSku: wvp.defaultSellerSku,
                            defaultPackageWeight: wvp.defaultPackageWeight,
                            defaultPackageLength: wvp.defaultPackageLength,
                            defaultPackageWidth: wvp.defaultPackageWidth,
                            defaultPackageHeight: wvp.defaultPackageHeight,
                        },
                    });

                    const levelIdMap = new Map<string, string>();
                    const optionIdMap = new Map<string, string>();

                    for (const level of wvp.variantLevels) {
                        const newLevel = await tx.wholesaleVariantLevel.create({
                            data: {
                                wholesaleVariableProductId: newWVP.id,
                                name: level.name,
                                sortOrder: level.sortOrder,
                                hasImages: level.hasImages,
                            },
                        });
                        levelIdMap.set(level.id, newLevel.id);

                        for (const option of level.options) {
                            const newOption = await tx.wholesaleVariantOption.create({
                                data: {
                                    variantLevelId: newLevel.id,
                                    name: option.name,
                                    sortOrder: option.sortOrder,
                                    videoType: option.videoType,
                                    videoUrl: option.videoUrl,
                                    videoFileId: option.videoFileId,
                                },
                            });
                            optionIdMap.set(option.id, newOption.id);

                            if (option.images.length > 0) {
                                await tx.wholesaleVariantOptionImage.createMany({
                                    data: option.images.map((img: any) => ({
                                        optionId: newOption.id,
                                        mediaFileId: img.mediaFileId,
                                        sortOrder: img.sortOrder,
                                        isPrimary: img.isPrimary,
                                    })),
                                });
                                await tx.mediaFile.updateMany({
                                    where: { id: { in: option.images.map((i: any) => i.mediaFileId) } },
                                    data: { usageCount: { increment: 1 }, isUsedInProducts: true },
                                });
                            }
                        }
                    }

                    if (wvp.imageBearingLevelId) {
                        const newLvlId = levelIdMap.get(wvp.imageBearingLevelId);
                        if (newLvlId) {
                            await tx.wholesaleVariableProduct.update({
                                where: { id: newWVP.id },
                                data: { imageBearingLevelId: newLvlId },
                            });
                        }
                    }

                    for (const variant of wvp.variants) {
                        await tx.wholesaleProductVariant.create({
                            data: {
                                wholesaleVariableProductId: newWVP.id,
                                level1OptionId: variant.level1OptionId
                                    ? (optionIdMap.get(variant.level1OptionId) ?? null)
                                    : null,
                                level2OptionId: variant.level2OptionId
                                    ? (optionIdMap.get(variant.level2OptionId) ?? null)
                                    : null,
                                level3OptionId: variant.level3OptionId
                                    ? (optionIdMap.get(variant.level3OptionId) ?? null)
                                    : null,
                                variantName: variant.variantName,
                                availability: variant.availability,
                                stock: variant.stock,
                                lowStockThreshold: variant.lowStockThreshold,
                                hasSellerSku: variant.hasSellerSku,
                                sellerSku: variant.sellerSku,
                                packageWeight: variant.packageWeight,
                                packageLength: variant.packageLength,
                                packageWidth: variant.packageWidth,
                                packageHeight: variant.packageHeight,
                                volumetricWeight: variant.volumetricWeight,
                            },
                        });
                    }
                    break;
                }
            }

            await this.logVersionTx(
                tx,
                base.id,
                sellerId,
                ProductChangeType.CREATED,
                `Duplicated from product: ${original.productId ?? original.id}`,
                { duplicatedFrom: original.productId ?? original.id },
            );

            return base;
        });

        return {
            success: true,
            message: 'Product duplicated as draft successfully',
            data: {
                id: newProduct.id,
                title: `Copy of ${original.title}`,
                status: ProductStatus.DRAFT,
            },
        };
    }

    // ─── Version History ─────────────────────────────────────────────────────

    async getProductVersions(sellerId: string, id: string) {
        const product = await this.findOwnedProduct(id, sellerId);

        const versions = await this.prisma.productVersion.findMany({
            where: { productId: product.id },
            orderBy: { versionNumber: 'desc' },
            select: {
                id: true,
                versionId: true,
                versionNumber: true,
                changeType: true,
                changeDescription: true,
                changedBy: true,
                changedByType: true,
                adminNotes: true,
                dataSnapshot: true,
                createdAt: true,
            },
        });

        return {
            success: true,
            data: {
                productId: product.productId,
                title: product.title,
                totalVersions: versions.length,
                versions,
            },
        };
    }

    // ─── Quick Price Update ──────────────────────────────────────────────────

    async updatePrice(sellerId: string, id: string, dto: UpdatePriceDto) {
        const product = await this.findOwnedProduct(id, sellerId, true);

        if (product.status === ProductStatus.DELETED) {
            throw new BadRequestException('Cannot update a deleted product');
        }
        if (product.status === ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException('Cannot update a product that is currently under admin review');
        }

        await this.prisma.$transaction(async (tx) => {
            switch (product.productType) {
                // ── Single ──────────────────────────────────────────────────
                case ProductType.SINGLE: {
                    const sp = (product as any).singleProduct;
                    const updateData: any = {};

                    if (dto.price !== undefined) updateData.price = new Decimal(dto.price);
                    if (dto.hasOfferPrice !== undefined) updateData.hasOfferPrice = dto.hasOfferPrice;
                    if (dto.hasOfferPrice === false) {
                        // Turning off the offer — clear all three fields atomically.
                        updateData.offerPrice     = null;
                        updateData.offerValidFrom = null;
                        updateData.offerValidTo   = null;
                    } else {
                        if (dto.offerPrice !== undefined) {
                            updateData.offerPrice = dto.offerPrice ? new Decimal(dto.offerPrice) : null;
                        }
                        if (dto.offerValidFrom !== undefined) {
                            updateData.offerValidFrom = dto.offerValidFrom ? new Date(dto.offerValidFrom) : null;
                        }
                        if (dto.offerValidTo !== undefined) {
                            updateData.offerValidTo = dto.offerValidTo ? new Date(dto.offerValidTo) : null;
                        }
                    }

                    // Recalculate discount percentage
                    const newPrice = dto.price ?? (sp ? Number(sp.price) : 0);
                    const rawOffer = dto.offerPrice !== undefined
                        ? dto.offerPrice
                        : sp?.offerPrice ? Number(sp.offerPrice) : null;
                    updateData.discountPercentage =
                        newPrice && rawOffer ? Math.round(((newPrice - rawOffer) / newPrice) * 100) : null;

                    if (Object.keys(updateData).length > 0) {
                        await tx.singleProduct.update({ where: { productId: product.id }, data: updateData });
                    }
                    break;
                }

                // ── Variable ────────────────────────────────────────────────
                case ProductType.VARIABLE: {
                    const vp = (product as any).variableProduct;
                    if (!vp) break;

                    if (dto.applyToAll) {
                        // Apply common values to ALL variants
                        if (dto.price === undefined) {
                            throw new BadRequestException('price is required when applyToAll is true');
                        }
                        const disc = dto.offerPrice
                            ? Math.round(((dto.price - dto.offerPrice) / dto.price) * 100)
                            : null;

                        const hasOffer = dto.hasOfferPrice !== false && !!dto.offerPrice;
                        await tx.productVariant.updateMany({
                            where: { variableProductId: vp.id },
                            data: {
                                price: new Decimal(dto.price),
                                offerPrice:     hasOffer && dto.offerPrice     ? new Decimal(dto.offerPrice) : null,
                                offerValidFrom: hasOffer && dto.offerValidFrom ? new Date(dto.offerValidFrom) : null,
                                offerValidTo:   hasOffer && dto.offerValidTo   ? new Date(dto.offerValidTo)   : null,
                                discountPercentage: disc,
                            },
                        });
                        // Sync defaults
                        await tx.variableProduct.update({
                            where: { id: vp.id },
                            data: {
                                defaultPrice: new Decimal(dto.price),
                                defaultOfferPrice:     hasOffer && dto.offerPrice     ? new Decimal(dto.offerPrice) : null,
                                defaultOfferValidFrom: hasOffer && dto.offerValidFrom ? new Date(dto.offerValidFrom) : null,
                                defaultOfferValidTo:   hasOffer && dto.offerValidTo   ? new Date(dto.offerValidTo)   : null,
                            },
                        });
                    } else if (dto.variants && dto.variants.length > 0) {
                        for (const vu of dto.variants) {
                            const updateData: any = {};
                            const curVariant = vp.variants?.find((v: any) => v.id === vu.variantId);

                            if (vu.price !== undefined) updateData.price = new Decimal(vu.price);
                            if (vu.offerPrice !== undefined) {
                                updateData.offerPrice = vu.offerPrice ? new Decimal(vu.offerPrice) : null;
                                // Clearing the offer price — also clear date range atomically.
                                if (!updateData.offerPrice) {
                                    updateData.offerValidFrom = null;
                                    updateData.offerValidTo   = null;
                                }
                            }
                            if (!('offerValidFrom' in updateData) && vu.offerValidFrom !== undefined) {
                                updateData.offerValidFrom = vu.offerValidFrom ? new Date(vu.offerValidFrom) : null;
                            }
                            if (!('offerValidTo' in updateData) && vu.offerValidTo !== undefined) {
                                updateData.offerValidTo = vu.offerValidTo ? new Date(vu.offerValidTo) : null;
                            }

                            const newPrice = vu.price ?? (curVariant ? Number(curVariant.price) : 0);
                            const newOffer = vu.offerPrice !== undefined
                                ? vu.offerPrice
                                : curVariant?.offerPrice ? Number(curVariant.offerPrice) : null;
                            updateData.discountPercentage =
                                newPrice && newOffer ? Math.round(((newPrice - newOffer) / newPrice) * 100) : null;

                            if (Object.keys(updateData).length > 0) {
                                await tx.productVariant.update({ where: { id: vu.variantId }, data: updateData });
                            }
                        }
                    }
                    break;
                }

                // ── Wholesale Single ─────────────────────────────────────────
                case ProductType.WHOLESALE_SINGLE: {
                    if (!dto.priceTiers?.length) break;
                    const wsp = (product as any).wholesaleSingleProduct;
                    const wspDiscountType: WholesaleDiscountType = dto.discountType ?? wsp?.discountType;
                    this.validatePriceTiers(wspDiscountType, dto.priceTiers);
                    const wspComputedTiers = this.computePriceTiers(wspDiscountType, dto.priceTiers);
                    await tx.wholesaleSingleProduct.update({
                        where: { productId: product.id },
                        data: {
                            discountType: wspDiscountType,
                            priceTiers: wspComputedTiers as any,
                            minimumOrderQuantity: this.deriveMOQ(wspDiscountType, wspComputedTiers),
                        },
                    });
                    break;
                }

                // ── Wholesale Variable ────────────────────────────────────────
                case ProductType.WHOLESALE_VARIABLE: {
                    if (!dto.priceTiers?.length) break;
                    const wvp = (product as any).wholesaleVariableProduct;
                    const wvpDiscountType: WholesaleDiscountType = dto.discountType ?? wvp?.discountType;
                    this.validatePriceTiers(wvpDiscountType, dto.priceTiers);
                    const wvpComputedTiers = this.computePriceTiers(wvpDiscountType, dto.priceTiers);
                    await tx.wholesaleVariableProduct.update({
                        where: { productId: product.id },
                        data: {
                            discountType: wvpDiscountType,
                            priceTiers: wvpComputedTiers as any,
                            minimumOrderQuantity: this.deriveMOQ(wvpDiscountType, wvpComputedTiers),
                        },
                    });
                    break;
                }
            }

            await tx.product.update({ where: { id: product.id }, data: { lastEditedAt: new Date() } });
            await this.logVersionTx(tx, product.id, sellerId, ProductChangeType.PRICE_CHANGED,
                'Seller updated product price directly', { updatedBy: sellerId });
        });

        await this.cartValidationQueue.add('price-changed', { productId: product.id });

        return { success: true, message: 'Price updated successfully' };
    }

    // ─── Quick Stock Update ──────────────────────────────────────────────────

    async updateStock(sellerId: string, id: string, dto: UpdateStockDto) {
        const product = await this.findOwnedProduct(id, sellerId, true);

        if (product.status === ProductStatus.DELETED) {
            throw new BadRequestException('Cannot update a deleted product');
        }

        await this.prisma.$transaction(async (tx) => {
            switch (product.productType) {
                // ── Single ──────────────────────────────────────────────────
                case ProductType.SINGLE: {
                    if (dto.stock === undefined) break;
                    await tx.singleProduct.update({
                        where: { productId: product.id },
                        data: { stock: dto.stock },
                    });
                    await this.productStock.syncStockStatus(tx, product.id, dto.stock);
                    break;
                }

                // ── Variable ────────────────────────────────────────────────
                case ProductType.VARIABLE: {
                    const vp = (product as any).variableProduct;
                    if (!vp) break;

                    if (dto.applyToAll) {
                        if (dto.stock === undefined) {
                            throw new BadRequestException('stock is required when applyToAll is true');
                        }
                        await tx.productVariant.updateMany({
                            where: { variableProductId: vp.id },
                            data: { stock: dto.stock },
                        });
                    } else if (dto.variants?.length) {
                        for (const vu of dto.variants) {
                            await tx.productVariant.update({
                                where: { id: vu.variantId },
                                data: { stock: vu.stock },
                            });
                        }
                    }

                    // Sync OUT_OF_STOCK status based on total stock
                    const allVariants = await tx.productVariant.findMany({
                        where: { variableProductId: vp.id },
                        select: { stock: true },
                    });
                    const total = allVariants.reduce((s, v) => s + v.stock, 0);
                    await this.productStock.syncStockStatus(tx, product.id, total);
                    break;
                }

                // ── Wholesale Single ─────────────────────────────────────────
                case ProductType.WHOLESALE_SINGLE: {
                    if (dto.stock === undefined) break;
                    await tx.wholesaleSingleProduct.update({
                        where: { productId: product.id },
                        data: { stock: dto.stock },
                    });
                    await this.productStock.syncStockStatus(tx, product.id, dto.stock);
                    break;
                }

                // ── Wholesale Variable ────────────────────────────────────────
                case ProductType.WHOLESALE_VARIABLE: {
                    const wvp = (product as any).wholesaleVariableProduct;
                    if (!wvp) break;

                    if (dto.applyToAll) {
                        if (dto.stock === undefined) {
                            throw new BadRequestException('stock is required when applyToAll is true');
                        }
                        await tx.wholesaleProductVariant.updateMany({
                            where: { wholesaleVariableProductId: wvp.id },
                            data: { stock: dto.stock },
                        });
                    } else if (dto.variants?.length) {
                        for (const vu of dto.variants) {
                            await tx.wholesaleProductVariant.update({
                                where: { id: vu.variantId },
                                data: { stock: vu.stock },
                            });
                        }
                    }

                    const allVariants = await tx.wholesaleProductVariant.findMany({
                        where: { wholesaleVariableProductId: wvp.id },
                        select: { stock: true },
                    });
                    const total = allVariants.reduce((s, v) => s + v.stock, 0);
                    await this.productStock.syncStockStatus(tx, product.id, total);
                    break;
                }
            }

            await tx.product.update({ where: { id: product.id }, data: { lastEditedAt: new Date() } });
            await this.logVersionTx(tx, product.id, sellerId, ProductChangeType.STOCK_UPDATED,
                'Seller updated product stock directly', { updatedBy: sellerId });
        });

        return { success: true, message: 'Stock updated successfully' };
    }

    // ─── Update Price & Stock (Combined) ─────────────────────────────────────

    async updatePriceStock(sellerId: string, id: string, dto: UpdatePriceStockDto) {
        // Infer expected product type from the body shape, then cross-check with DB.
        const bodyType = this.inferBodyType(dto);

        const product = await this.loadProductForPriceStock(id, sellerId);

        if (bodyType !== product.productType) {
            throw new BadRequestException(
                `Invalid payload for product type ${product.productType}`,
            );
        }
        if (product.status === ProductStatus.DELETED) {
            throw new BadRequestException('Cannot update a deleted product');
        }
        if (product.status === ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException(
                'Cannot update a product that is currently under admin review',
            );
        }

        const existingVariantIds = this.extractVariantIds(product);

        switch (product.productType) {
            case ProductType.SINGLE:
                this.validateSinglePriceStockBody(dto);
                break;
            case ProductType.VARIABLE:
                this.validateVariablePriceStockBody(dto, existingVariantIds);
                break;
            case ProductType.WHOLESALE_SINGLE:
                this.validateWholesaleSinglePriceStockBody(dto);
                break;
            case ProductType.WHOLESALE_VARIABLE:
                this.validateWholesaleVariablePriceStockBody(dto, existingVariantIds);
                break;
        }

        await this.prisma.$transaction(async (tx) => {
            switch (product.productType) {
                case ProductType.SINGLE:
                    await this.applyPriceStockSingle(tx, product, dto);
                    break;
                case ProductType.VARIABLE:
                    await this.applyPriceStockVariable(tx, product, dto);
                    break;
                case ProductType.WHOLESALE_SINGLE:
                    await this.applyPriceStockWholesaleSingle(tx, product, dto);
                    break;
                case ProductType.WHOLESALE_VARIABLE:
                    await this.applyPriceStockWholesaleVariable(tx, product, dto);
                    break;
            }

            await tx.product.update({
                where: { id: product.id },
                data: { lastEditedAt: new Date() },
            });

            await this.logVersionTx(
                tx,
                product.id,
                sellerId,
                ProductChangeType.PRICE_CHANGED,
                'Seller updated product price and stock',
                { updatedBy: sellerId },
            );
        });

        await this.cartValidationQueue.add('price-changed', { productId: product.id });

        return { message: 'Price and stock updated successfully' };
    }

    // ─── Price-stock: load ────────────────────────────────────────────────────

    private async loadProductForPriceStock(id: string, sellerId: string) {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ id }, { productId: id }] },
            include: {
                singleProduct: {
                    select: { price: true, hasOfferPrice: true, offerPrice: true, stock: true },
                },
                variableProduct: {
                    select: { id: true, variants: { select: { id: true } } },
                },
                wholesaleSingleProduct: {
                    select: { discountType: true, stock: true },
                },
                wholesaleVariableProduct: {
                    select: {
                        id: true,
                        discountType: true,
                        variants: { select: { id: true } },
                    },
                },
            },
        });

        if (!product) throw new NotFoundException('Product not found');
        if (product.sellerId !== sellerId) {
            throw new ForbiddenException(
                'You do not have permission to access this product',
            );
        }
        return product;
    }

    // ─── Price-stock: body type inference ────────────────────────────────────

    private inferBodyType(dto: UpdatePriceStockDto): ProductType {
        const hasVariants    = dto.variants !== undefined;
        const hasDiscountType = dto.discountType !== undefined;
        const hasPriceTiers  = dto.priceTiers !== undefined;
        const hasPrice       = dto.price !== undefined;

        if (hasVariants && hasDiscountType)                      return ProductType.WHOLESALE_VARIABLE;
        if (hasDiscountType && hasPriceTiers && !hasVariants)    return ProductType.WHOLESALE_SINGLE;
        if (hasVariants && !hasDiscountType)                     return ProductType.VARIABLE;
        if (hasPrice && !hasVariants && !hasDiscountType)        return ProductType.SINGLE;

        throw new BadRequestException(
            'Request body does not match any known product type schema. ' +
            'Expected one of: { price, stock } | { variants[] } | { discountType, priceTiers, stock } | { discountType, priceTiers, variants[] }',
        );
    }

    private extractVariantIds(product: any): string[] {
        switch (product.productType as ProductType) {
            case ProductType.VARIABLE:
                return (product.variableProduct?.variants ?? []).map((v: any) => v.id);
            case ProductType.WHOLESALE_VARIABLE:
                return (product.wholesaleVariableProduct?.variants ?? []).map((v: any) => v.id);
            default:
                return [];
        }
    }

    // ─── Price-stock: per-type validation ────────────────────────────────────

    private validateSinglePriceStockBody(dto: UpdatePriceStockDto): void {
        if (!dto.price || dto.price <= 0) {
            throw new BadRequestException('price is required and must be > 0');
        }
        if (dto.hasOfferPrice === undefined || dto.hasOfferPrice === null) {
            throw new BadRequestException('hasOfferPrice is required');
        }
        if (dto.stock === undefined || dto.stock === null || dto.stock < 0) {
            throw new BadRequestException('stock is required and must be >= 0');
        }
        if (dto.hasOfferPrice) {
            if (!dto.offerPrice) {
                throw new BadRequestException('offerPrice is required when hasOfferPrice is true');
            }
            if (dto.offerPrice >= dto.price) {
                throw new BadRequestException('offerPrice must be less than price');
            }
            if (!dto.offerValidFrom) {
                throw new BadRequestException('offerValidFrom is required when hasOfferPrice is true');
            }
            if (!dto.offerValidTo) {
                throw new BadRequestException('offerValidTo is required when hasOfferPrice is true');
            }
            validateOfferDates(dto.offerValidFrom, dto.offerValidTo);
        }
    }

    private validateVariablePriceStockBody(
        dto: UpdatePriceStockDto,
        existingVariantIds: string[],
    ): void {
        if (!dto.variants || dto.variants.length === 0) {
            throw new BadRequestException('variants array is required for variable products');
        }

        const existingIdSet = new Set(existingVariantIds);
        const bodyIdSet     = new Set(dto.variants.map((v) => v.variantId));

        // All existing variants must be present (mobile sends full snapshot)
        for (const existingId of existingIdSet) {
            if (!bodyIdSet.has(existingId)) {
                throw new BadRequestException(
                    `Variant ${existingId} is missing — all variants must be included`,
                );
            }
        }

        // No unknown variant IDs (ownership check — variantId must belong to this product)
        for (const bodyId of bodyIdSet) {
            if (!existingIdSet.has(bodyId)) {
                throw new BadRequestException(
                    `Variant ${bodyId} not found on this product`,
                );
            }
        }

        for (const v of dto.variants) {
            if (v.stock === undefined || v.stock === null || v.stock < 0) {
                throw new BadRequestException(
                    `Variant ${v.variantId}: stock is required and must be >= 0`,
                );
            }

            if (!v.isEnabled) continue; // disabled variants: only stock matters

            if (!v.price || v.price <= 0) {
                throw new BadRequestException(
                    `Variant ${v.variantId}: price is required and must be > 0 when enabled`,
                );
            }
            if (v.hasOfferPrice === undefined || v.hasOfferPrice === null) {
                throw new BadRequestException(
                    `Variant ${v.variantId}: hasOfferPrice is required when enabled`,
                );
            }
            if (v.hasOfferPrice) {
                if (!v.offerPrice) {
                    throw new BadRequestException(
                        `Variant ${v.variantId}: offerPrice is required when hasOfferPrice is true`,
                    );
                }
                if (v.offerPrice >= v.price!) {
                    throw new BadRequestException(
                        `Variant ${v.variantId}: offerPrice must be less than price`,
                    );
                }
                if (!v.offerValidFrom || !v.offerValidTo) {
                    throw new BadRequestException(
                        `Variant ${v.variantId}: offerValidFrom and offerValidTo are required when hasOfferPrice is true`,
                    );
                }
                validateOfferDates(v.offerValidFrom, v.offerValidTo, `Variant ${v.variantId}`);
            }
        }
    }

    private validateWholesaleSinglePriceStockBody(dto: UpdatePriceStockDto): void {
        if (!dto.discountType) {
            throw new BadRequestException('discountType is required');
        }
        if (!dto.priceTiers || dto.priceTiers.length === 0) {
            throw new BadRequestException('priceTiers is required and must have at least one tier');
        }
        if (dto.stock === undefined || dto.stock === null || dto.stock < 0) {
            throw new BadRequestException('stock is required and must be >= 0');
        }
        this.validatePriceTiers(dto.discountType, dto.priceTiers);
    }

    private validateWholesaleVariablePriceStockBody(
        dto: UpdatePriceStockDto,
        existingVariantIds: string[],
    ): void {
        if (!dto.discountType) {
            throw new BadRequestException('discountType is required');
        }
        if (!dto.priceTiers || dto.priceTiers.length === 0) {
            throw new BadRequestException('priceTiers is required and must have at least one tier');
        }
        if (!dto.variants || dto.variants.length === 0) {
            throw new BadRequestException(
                'variants array is required for wholesale variable products',
            );
        }

        this.validatePriceTiers(dto.discountType, dto.priceTiers);

        const existingIdSet = new Set(existingVariantIds);
        const bodyIdSet     = new Set(dto.variants.map((v) => v.variantId));

        for (const existingId of existingIdSet) {
            if (!bodyIdSet.has(existingId)) {
                throw new BadRequestException(
                    `Variant ${existingId} is missing — all variants must be included`,
                );
            }
        }
        for (const bodyId of bodyIdSet) {
            if (!existingIdSet.has(bodyId)) {
                throw new BadRequestException(
                    `Variant ${bodyId} not found on this product`,
                );
            }
        }

        for (const v of dto.variants) {
            if (v.stock === undefined || v.stock === null || v.stock < 0) {
                throw new BadRequestException(
                    `Variant ${v.variantId}: stock is required and must be >= 0`,
                );
            }
            if (v.isEnabled === undefined || v.isEnabled === null) {
                throw new BadRequestException(
                    `Variant ${v.variantId}: isEnabled is required`,
                );
            }
        }
    }

    // ─── Price-stock: per-type persistence ───────────────────────────────────

    private async applyPriceStockSingle(
        tx: any,
        product: any,
        dto: UpdatePriceStockDto,
    ): Promise<void> {
        const discountPercentage =
            dto.hasOfferPrice && dto.offerPrice
                ? Math.round(((dto.price! - dto.offerPrice) / dto.price!) * 100)
                : null;

        await tx.singleProduct.update({
            where: { productId: product.id },
            data: {
                price:          new Decimal(dto.price!),
                hasOfferPrice:  dto.hasOfferPrice!,
                offerPrice:     dto.hasOfferPrice ? new Decimal(dto.offerPrice!) : null,
                offerValidFrom: dto.hasOfferPrice ? new Date(dto.offerValidFrom!) : null,
                offerValidTo:   dto.hasOfferPrice ? new Date(dto.offerValidTo!) : null,
                stock:          dto.stock!,
                discountPercentage,
            },
        });

        await this.productStock.syncStockStatus(tx, product.id, dto.stock!);
    }

    private async applyPriceStockVariable(
        tx: any,
        product: any,
        dto: UpdatePriceStockDto,
    ): Promise<void> {
        for (const v of dto.variants!) {
            const clearOffer = !v.isEnabled || !v.hasOfferPrice;
            const discountPercentage =
                !clearOffer && v.offerPrice
                    ? Math.round(((v.price! - v.offerPrice) / v.price!) * 100)
                    : null;

            // Keep ProductVariant.status in sync with isEnabled + stock state,
            // matching the same rules used in variable-product.service.ts.
            const variantStatus = !v.isEnabled
                ? ProductVariantStatus.DISABLED
                : v.stock === 0
                    ? ProductVariantStatus.OUT_OF_STOCK
                    : ProductVariantStatus.ACTIVE;

            const updateData: any = {
                isEnabled:      v.isEnabled,
                status:         variantStatus,
                offerPrice:     clearOffer ? null : new Decimal(v.offerPrice!),
                offerValidFrom: clearOffer ? null : new Date(v.offerValidFrom!),
                offerValidTo:   clearOffer ? null : new Date(v.offerValidTo!),
                stock:          v.stock,
                discountPercentage,
            };

            // Only write price when enabled — preserves existing DB price for disabled variants.
            if (v.isEnabled) {
                updateData.price = new Decimal(v.price!);
            }

            await tx.productVariant.update({
                where: { id: v.variantId },
                data:  updateData,
            });
        }

        const allDisabled  = dto.variants!.every((v) => !v.isEnabled);
        const enabledStock = dto.variants!
            .filter((v) => v.isEnabled)
            .reduce((s, v) => s + v.stock, 0);

        if (allDisabled) {
            // Every variant disabled → product must be INACTIVE.
            // Only transition from sellable states; an already-INACTIVE product
            // (manually deactivated by seller via toggle) is left untouched.
            if (
                product.status === ProductStatus.APPROVED ||
                product.status === ProductStatus.OUT_OF_STOCK
            ) {
                await tx.product.update({
                    where: { id: product.id },
                    data: { status: ProductStatus.INACTIVE },
                });
            }
        } else {
            // At least one variant re-enabled.
            // Recover from INACTIVE only when it was caused by all-variants-disabled
            // (product.availability is still true in that case). If availability=false
            // the seller deliberately deactivated the product — respect that.
            if (
                product.status === ProductStatus.INACTIVE &&
                product.availability === true
            ) {
                await tx.product.update({
                    where: { id: product.id },
                    data: {
                        status: enabledStock > 0
                            ? ProductStatus.APPROVED
                            : ProductStatus.OUT_OF_STOCK,
                    },
                });
            }

            // syncStockStatus handles APPROVED ↔ OUT_OF_STOCK transitions
            await this.productStock.syncStockStatus(tx, product.id, enabledStock);
        }
    }

    private async applyPriceStockWholesaleSingle(
        tx: any,
        product: any,
        dto: UpdatePriceStockDto,
    ): Promise<void> {
        const computedTiers = this.computePriceTiers(dto.discountType!, dto.priceTiers!);
        const moq           = this.deriveMOQ(dto.discountType!, computedTiers);

        await tx.wholesaleSingleProduct.update({
            where: { productId: product.id },
            data: {
                discountType:          dto.discountType!,
                priceTiers:            computedTiers as any,
                minimumOrderQuantity:  moq,
                stock:                 dto.stock!,
            },
        });

        await this.productStock.syncStockStatus(tx, product.id, dto.stock!);
    }

    private async applyPriceStockWholesaleVariable(
        tx: any,
        product: any,
        dto: UpdatePriceStockDto,
    ): Promise<void> {
        const computedTiers = this.computePriceTiers(dto.discountType!, dto.priceTiers!);
        const moq           = this.deriveMOQ(dto.discountType!, computedTiers);

        await tx.wholesaleVariableProduct.update({
            where: { productId: product.id },
            data: {
                discountType:         dto.discountType!,
                priceTiers:           computedTiers as any,
                minimumOrderQuantity: moq,
            },
        });

        for (const v of dto.variants!) {
            await tx.wholesaleProductVariant.update({
                where: { id: v.variantId },
                data: {
                    availability: v.isEnabled, // body.isEnabled maps to DB.availability
                    stock:        v.stock,
                },
            });
        }

        // Sum all variant stocks (enabled + disabled) for wholesale threshold check.
        const totalStock = dto.variants!.reduce((s, v) => s + v.stock, 0);
        await this.productStock.syncStockStatus(tx, product.id, totalStock);
    }

    // ─── Private Helpers ─────────────────────────────────────────────────────

    /** Find a product owned by the seller; throws if not found or not owned. */
    private async findOwnedProduct(id: string, sellerId: string, withTypeData = false) {
        const include: any = withTypeData
            ? {
                  singleProduct: { select: { price: true, offerPrice: true, stock: true } },
                  variableProduct: {
                      include: {
                          variants: { select: { id: true, price: true, offerPrice: true, stock: true } },
                      },
                  },
                  wholesaleSingleProduct: { select: { discountType: true, priceTiers: true, stock: true } },
                  wholesaleVariableProduct: {
                      include: {
                          variants: { select: { id: true, stock: true } },
                      },
                  },
              }
            : undefined;

        const product = await this.prisma.product.findFirst({
            where: { OR: [{ id }, { productId: id }] },
            include,
        });

        if (!product) throw new NotFoundException('Product not found');
        if (product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to access this product');
        }
        return product;
    }

    /**
     * Resolve a category ID (any level) into a Prisma where clause filtering on
     * categoryLevel3Id. L1/L2 categories are expanded to their leaf descendants.
     */
    private async buildCategoryFilter(categoryId: string): Promise<any | null> {
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
            select: { level: true },
        });

        if (!category) return null;

        if (category.level === 3) {
            return { categoryLevel3Id: categoryId };
        }

        if (category.level === 2) {
            const l3s = await this.prisma.category.findMany({
                where: { parentId: categoryId },
                select: { id: true },
            });
            return { categoryLevel3Id: { in: l3s.map((c) => c.id) } };
        }

        // Level 1 — two hops to reach L3
        const l2s = await this.prisma.category.findMany({
            where: { parentId: categoryId },
            select: { id: true },
        });
        const l3s = await this.prisma.category.findMany({
            where: { parentId: { in: l2s.map((c) => c.id) } },
            select: { id: true },
        });
        return { categoryLevel3Id: { in: l3s.map((c) => c.id) } };
    }

    private buildDbOrderBy(sortBy: SellerProductSortBy): any {
        switch (sortBy) {
            case SellerProductSortBy.DATE_CREATED_DESC:  return { createdAt: 'desc' };
            case SellerProductSortBy.DATE_CREATED_ASC:   return { createdAt: 'asc' };
            case SellerProductSortBy.DATE_MODIFIED_DESC: return { updatedAt: 'desc' };
            case SellerProductSortBy.DATE_MODIFIED_ASC:  return { updatedAt: 'asc' };
            case SellerProductSortBy.VIEWS_DESC:         return { viewCount: 'desc' };
            default: return { createdAt: 'desc' };
        }
    }

    private sortInMemory(
        products: any[],
        sortBy: SellerProductSortBy,
        orderStatMap: Map<string, { count: number; lastAt: Date | null }>,
    ): any[] {
        return [...products].sort((a, b) => {
            switch (sortBy) {
                case SellerProductSortBy.PRICE_ASC:
                    return (this.extractPriceFrom(a) ?? Infinity) - (this.extractPriceFrom(b) ?? Infinity);
                case SellerProductSortBy.PRICE_DESC:
                    return (this.extractPriceFrom(b) ?? -Infinity) - (this.extractPriceFrom(a) ?? -Infinity);
                case SellerProductSortBy.STOCK_ASC:
                    return this.extractTotalStock(a) - this.extractTotalStock(b);
                case SellerProductSortBy.SALES_DESC:
                    return (orderStatMap.get(b.id)?.count ?? 0) - (orderStatMap.get(a.id)?.count ?? 0);
                case SellerProductSortBy.LAST_SOLD_DESC: {
                    const ta = orderStatMap.get(a.id)?.lastAt?.getTime() ?? 0;
                    const tb = orderStatMap.get(b.id)?.lastAt?.getTime() ?? 0;
                    return tb - ta;
                }
                default:
                    return 0;
            }
        });
    }

    private async batchOrderStats(
        productIds: string[],
    ): Promise<Map<string, { count: number; lastAt: Date | null }>> {
        const map = new Map<string, { count: number; lastAt: Date | null }>();
        if (!productIds.length) return map;
        const stats = await this.prisma.orderItem.groupBy({
            by: ['productId'],
            where: { productId: { in: productIds } },
            _count: { _all: true },
            _max: { createdAt: true },
        });
        for (const s of stats) {
            map.set(s.productId, { count: s._count._all, lastAt: s._max.createdAt ?? null });
        }
        return map;
    }

    // ─── Response mapping ─────────────────────────────────────────────────────

    private mapToListItem(
        p: any,
        orderStatMap: Map<string, { count: number; lastAt: Date | null }>,
    ): SellerProductListItemDto {
        const cat3 = p.categoryLevel3;
        const cat2 = cat3?.parent;
        const cat1 = cat2?.parent;

        return new SellerProductListItemDto({
            id: p.id,
            productId: p.productId,
            productType: p.productType,
            title: p.title,
            slug: p.slug,
            status: p.status === ProductStatus.PENDING ? ProductStatus.UNDER_REVIEW : p.status,
            availability: p.availability,
            primaryImage: (() => {
                const productImg = p.images?.[0];
                if (productImg) {
                    return {
                        url: productImg.mediaFile?.s3Url ?? '',
                        thumbnailUrl: productImg.mediaFile?.thumbnailUrl ?? null,
                    };
                }
                const optionImg =
                    p.wholesaleVariableProduct?.variantLevels?.[0]?.options?.[0]?.images?.[0] ??
                    p.variableProduct?.variantLevels?.[0]?.options?.[0]?.images?.[0];
                if (optionImg) {
                    return {
                        url: optionImg.mediaFile?.s3Url ?? '',
                        thumbnailUrl: optionImg.mediaFile?.thumbnailUrl ?? null,
                    };
                }
                return null;
            })(),
            categoryLevel3Name: cat3?.name ?? '',
            categoryLevel2Name: cat2?.name ?? null,
            categoryLevel1Name: cat1?.name ?? null,
            brandName: p.brand?.name ?? p.brandName ?? null,
            priceFrom: this.extractPriceFrom(p),
            priceTo: this.extractPriceTo(p),
            totalStock: this.extractTotalStock(p),
            variantCount: this.extractVariantCount(p),
            rejectionReasons: p.rejectionReasons ?? [],
            rejectionCustomReason: p.rejectionCustomReason ?? null,
            createdAt: p.createdAt,
            updatedAt: p.updatedAt,
            submittedAt: p.submittedAt,
            approvedAt: p.approvedAt,
            rejectedAt: p.rejectedAt,
            lastEditedAt: p.lastEditedAt,
            discountType: p.wholesaleSingleProduct?.discountType ?? p.wholesaleVariableProduct?.discountType ?? null,
            priceTiers: p.wholesaleSingleProduct?.priceTiers ?? p.wholesaleVariableProduct?.priceTiers ?? null,
            stats: {
                views: p.viewCount ?? 0,
                wishlists: p._count?.wishlistItems ?? 0,
                carts: p._count?.cartItems ?? 0,
                orders: orderStatMap.get(p.id)?.count ?? 0,
            },
        });
    }

    private extractPriceFrom(p: any): number | null {
        switch (p.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = p.singleProduct;
                return sp ? Number(sp.price) : null;
            }
            case ProductType.VARIABLE: {
                const vp = p.variableProduct;
                if (!vp) return null;
                const prices = (vp.variants ?? []).map((v: any) => Number(v.price)).filter(Boolean);
                if (prices.length > 0) return Math.min(...prices);
                return vp.defaultPrice ? Number(vp.defaultPrice) : 0;
            }
            case ProductType.WHOLESALE_SINGLE: {
                const tiers: any[] = p.wholesaleSingleProduct?.priceTiers ?? [];
                return tiers[0] ? (tiers[0].unitPrice ?? tiers[0].cartonPrice ?? null) : null;
            }
            case ProductType.WHOLESALE_VARIABLE: {
                const tiers: any[] = p.wholesaleVariableProduct?.priceTiers ?? [];
                return tiers[0] ? (tiers[0].unitPrice ?? tiers[0].cartonPrice ?? null) : null;
            }
            default: return null;
        }
    }

    private extractPriceTo(p: any): number | null {
        if (p.productType !== ProductType.VARIABLE) return null;
        const variants = p.variableProduct?.variants ?? [];
        const prices = variants.map((v: any) => Number(v.price)).filter(Boolean);
        return prices.length > 1 ? Math.max(...prices) : null;
    }

    private extractTotalStock(p: any): number {
        switch (p.productType as ProductType) {
            case ProductType.SINGLE:
                return p.singleProduct?.stock ?? 0;
            case ProductType.VARIABLE:
                return (p.variableProduct?.variants ?? []).reduce((s: number, v: any) => s + (v.stock ?? 0), 0);
            case ProductType.WHOLESALE_SINGLE:
                return p.wholesaleSingleProduct?.stock ?? 0;
            case ProductType.WHOLESALE_VARIABLE:
                return (p.wholesaleVariableProduct?.variants ?? []).reduce((s: number, v: any) => s + (v.stock ?? 0), 0);
            default: return 0;
        }
    }

    private extractVariantCount(p: any): number {
        if (p.productType === ProductType.VARIABLE) return p.variableProduct?.variants?.length ?? 0;
        if (p.productType === ProductType.WHOLESALE_VARIABLE) return p.wholesaleVariableProduct?.variants?.length ?? 0;
        return 0;
    }

    private deriveMOQ(discountType: WholesaleDiscountType, computedTiers: any[]): number {
        if (!computedTiers?.length) return 1;
        const first = computedTiers[0];
        const isCarton = (
            [
                WholesaleDiscountType.CARTON_FIXED_PRICE,
                WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT,
                WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE,
            ] as WholesaleDiscountType[]
        ).includes(discountType);
        return isCarton ? first.minCartons : first.minQuantity;
    }

    private validatePriceTiers(discountType: WholesaleDiscountType, tiers: PriceTierInputDto[]): void {
        if (!tiers || tiers.length === 0) {
            throw new BadRequestException('At least one price tier is required');
        }

        const isQuantityBased = (
            [
                WholesaleDiscountType.FIXED_PRICE,
                WholesaleDiscountType.DISCOUNT_AMOUNT,
                WholesaleDiscountType.DISCOUNT_PERCENTAGE,
            ] as WholesaleDiscountType[]
        ).includes(discountType);

        const isCartonBased = (
            [
                WholesaleDiscountType.CARTON_FIXED_PRICE,
                WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT,
                WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE,
            ] as WholesaleDiscountType[]
        ).includes(discountType);

        if (isCartonBased) {
            const unitsPerCarton = tiers[0].unitsPerCarton;
            if (!unitsPerCarton || unitsPerCarton < 1) {
                throw new BadRequestException('Tier 1: unitsPerCarton is required');
            }
            for (let i = 1; i < tiers.length; i++) {
                if (tiers[i].unitsPerCarton !== unitsPerCarton) {
                    throw new BadRequestException('Units per carton must remain the same across all tiers');
                }
            }
        }

        for (let i = 0; i < tiers.length; i++) {
            const tier = tiers[i];
            const tierLabel = `Tier ${i + 1}`;
            const prev = i > 0 ? tiers[i - 1] : null;

            if (isQuantityBased) {
                if (!tier.minQuantity || tier.minQuantity < 1)
                    throw new BadRequestException(`${tierLabel}: minQuantity is required and must be >= 1`);
                if (!tier.unitPrice || tier.unitPrice <= 0)
                    throw new BadRequestException(`${tierLabel}: unitPrice is required and must be > 0`);
                if (prev && tier.minQuantity <= prev.minQuantity!)
                    throw new BadRequestException('The minimum quantity for each tier must be higher than the previous tier');
            }

            if (isCartonBased) {
                if (!tier.minCartons || tier.minCartons < 1)
                    throw new BadRequestException(`${tierLabel}: minCartons is required and must be >= 1`);
                if (!tier.cartonPrice || tier.cartonPrice <= 0)
                    throw new BadRequestException(`${tierLabel}: cartonPrice is required and must be > 0`);
                if (!tier.unitsPerCarton || tier.unitsPerCarton < 1)
                    throw new BadRequestException(`${tierLabel}: unitsPerCarton is required and must be >= 1`);
                if (prev && tier.minCartons <= prev.minCartons!)
                    throw new BadRequestException('The minimum cartons for each tier must be higher than the previous tier');
            }

            switch (discountType) {
                case WholesaleDiscountType.FIXED_PRICE:
                    if (prev && tier.unitPrice! >= prev.unitPrice!)
                        throw new BadRequestException('The unit price for each tier must be lower than the previous tier');
                    break;
                case WholesaleDiscountType.DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0)
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    if (tier.discountAmount >= tier.unitPrice!)
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than unitPrice`);
                    if (prev && tier.discountAmount <= prev.discountAmount!)
                        throw new BadRequestException('The discount amount for each tier must be higher than the previous tier');
                    break;
                case WholesaleDiscountType.DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage <= 0)
                        throw new BadRequestException(`${tierLabel}: discountPercentage is required and must be > 0`);
                    if (tier.discountPercentage >= 100)
                        throw new BadRequestException(`${tierLabel}: discountPercentage must be less than 100`);
                    if (prev && tier.discountPercentage <= prev.discountPercentage!)
                        throw new BadRequestException('The discount percentage for each tier must be higher than the previous tier');
                    break;
                case WholesaleDiscountType.CARTON_FIXED_PRICE:
                    if (prev && tier.cartonPrice! >= prev.cartonPrice!)
                        throw new BadRequestException('The carton price for each tier must be lower than the previous tier');
                    break;
                case WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0)
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    if (tier.discountAmount >= tier.cartonPrice!)
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than cartonPrice`);
                    if (prev && tier.discountAmount <= prev.discountAmount!)
                        throw new BadRequestException('The discount amount for each tier must be higher than the previous tier');
                    break;
                case WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage <= 0)
                        throw new BadRequestException(`${tierLabel}: discountPercentage is required and must be > 0`);
                    if (tier.discountPercentage >= 100)
                        throw new BadRequestException(`${tierLabel}: discountPercentage must be less than 100`);
                    if (prev && tier.discountPercentage <= prev.discountPercentage!)
                        throw new BadRequestException('The discount percentage for each tier must be higher than the previous tier');
                    break;
            }
        }
    }

    private computePriceTiers(discountType: WholesaleDiscountType, tiers: PriceTierInputDto[]): any[] {
        return tiers.map((tier) => {
            switch (discountType) {
                case WholesaleDiscountType.FIXED_PRICE:
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                    };
                case WholesaleDiscountType.DISCOUNT_AMOUNT: {
                    const finalUnitPrice = parseFloat((tier.unitPrice! - tier.discountAmount!).toFixed(2));
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                        discountAmount: parseFloat(tier.discountAmount!.toFixed(2)),
                        finalUnitPrice,
                    };
                }
                case WholesaleDiscountType.DISCOUNT_PERCENTAGE: {
                    const finalUnitPrice = parseFloat((tier.unitPrice! * (1 - tier.discountPercentage! / 100)).toFixed(2));
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                        discountPercentage: parseFloat(tier.discountPercentage!.toFixed(2)),
                        finalUnitPrice,
                    };
                }
                case WholesaleDiscountType.CARTON_FIXED_PRICE: {
                    const unitPrice = parseFloat((tier.cartonPrice! / tier.unitsPerCarton!).toFixed(2));
                    return {
                        minCartons: tier.minCartons,
                        cartonPrice: parseFloat(tier.cartonPrice!.toFixed(2)),
                        unitsPerCarton: tier.unitsPerCarton,
                        unitPrice,
                    };
                }
                case WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT: {
                    const finalCartonPrice = parseFloat((tier.cartonPrice! - tier.discountAmount!).toFixed(2));
                    const unitPrice = parseFloat((finalCartonPrice / tier.unitsPerCarton!).toFixed(2));
                    return {
                        minCartons: tier.minCartons,
                        cartonPrice: parseFloat(tier.cartonPrice!.toFixed(2)),
                        unitsPerCarton: tier.unitsPerCarton,
                        discountAmount: parseFloat(tier.discountAmount!.toFixed(2)),
                        unitPrice,
                        finalCartonPrice,
                    };
                }
                case WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE: {
                    const finalCartonPrice = parseFloat((tier.cartonPrice! * (1 - tier.discountPercentage! / 100)).toFixed(2));
                    const unitPrice = parseFloat((finalCartonPrice / tier.unitsPerCarton!).toFixed(2));
                    return {
                        minCartons: tier.minCartons,
                        cartonPrice: parseFloat(tier.cartonPrice!.toFixed(2)),
                        unitsPerCarton: tier.unitsPerCarton,
                        discountPercentage: parseFloat(tier.discountPercentage!.toFixed(2)),
                        unitPrice,
                        finalCartonPrice,
                    };
                }
            }
        });
    }

    private async logVersionTx(
        tx: any,
        productId: string,
        changedBy: string,
        changeType: ProductChangeType,
        changeDescription: string,
        dataSnapshot: Record<string, any>,
    ) {
        const last = await tx.productVersion.findFirst({
            where: { productId },
            orderBy: { versionNumber: 'desc' },
            select: { versionNumber: true },
        });
        const versionNumber = (last?.versionNumber ?? 0) + 1;
        const versionId = `PRD-VER-${Date.now().toString(36).toUpperCase()}-${Math.random()
            .toString(36)
            .substring(2, 6)
            .toUpperCase()}`;

        return tx.productVersion.create({
            data: {
                versionId,
                productId,
                versionNumber,
                changeType,
                changeDescription,
                dataSnapshot,
                changedBy,
                changedByType: ChangedByType.SELLER,
            },
        });
    }
}
