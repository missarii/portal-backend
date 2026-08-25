import {
    Injectable,
    Logger,
    NotFoundException,
    BadRequestException,
    ConflictException,
    ForbiddenException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { ProductType, ProductStatus, ChangedByType, ProductChangeType } from '@prisma/client';
import { CART_VALIDATION_QUEUE } from '../../../cart/processors/cart-validation.processor';
import { ListProductsQueryDto } from '../dto/list-products.dto';
import { ReviewProductDto, FieldDecisionDto, CombinationDecisionDto, OptionMediaDecisionDto, RejectForViolationDto } from '../dto/review-product.dto';

const CLAIM_TIMEOUT_HOURS = 24;
const MAX_ACTIVE_CLAIMS = 10;

// ─── Prisma include for full product detail ───────────────────────────────────

const MEDIA_FILE_SELECT = {
    id: true,
    fileId: true,
    originalName: true,
    s3Url: true,
    thumbnailUrl: true,
    fileType: true,
    processingStatus: true,
};

const FULL_PRODUCT_INCLUDE = {
    // Single product type-specific data
    singleProduct: true,

    // Variable product type-specific data
    variableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: {
                            images: {
                                include: { mediaFile: { select: MEDIA_FILE_SELECT } },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: MEDIA_FILE_SELECT },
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

    // Wholesale single product type-specific data
    wholesaleSingleProduct: true,

    // Wholesale variable product type-specific data
    wholesaleVariableProduct: {
        include: {
            variantLevels: {
                include: {
                    options: {
                        include: {
                            images: {
                                include: { mediaFile: { select: MEDIA_FILE_SELECT } },
                                orderBy: { sortOrder: 'asc' as const },
                            },
                            videoFile: { select: MEDIA_FILE_SELECT },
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

    // Common media
    images: {
        include: { mediaFile: { select: MEDIA_FILE_SELECT } },
        orderBy: { sortOrder: 'asc' as const },
    },
    videoFile: { select: MEDIA_FILE_SELECT },
    sizeGuideImage: { select: MEDIA_FILE_SELECT },

    // Seller and store
    seller: {
        select: {
            id: true,
            partnerId: true,
            email: true,
            mobile: true,
            store: {
                select: {
                    storeId: true,
                    storeName: true,
                },
            },
        },
    },

    // Category hierarchy
    categoryLevel1: { select: { id: true, name: true, slug: true } },
    categoryLevel2: { select: { id: true, name: true, slug: true } },
    // Include parent chain so we can derive level1/level2 when only level3 is stored
    categoryLevel3: {
        select: {
            id: true, name: true, slug: true,
            parent: {
                select: {
                    id: true, name: true, slug: true,
                    parent: { select: { id: true, name: true, slug: true } },
                },
            },
        },
    },

    // Brand
    brand: { select: { id: true, name: true } },

    // Country of import
    importCountry: { select: { id: true, name: true, iso3: true } },
} as const;

@Injectable()
export class ProductManagementService {
    private readonly logger = new Logger(ProductManagementService.name);

    constructor(
        private readonly prisma: PrismaService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) { }

    // ─── List Products ───────────────────────────────────────────────────────

    async listProducts(query: ListProductsQueryDto, adminId: string) {
        const {
            status,
            productType,
            search,
            sellerId,
            myClaims,
            resubmitted,
            startDate,
            endDate,
            page = 1,
            limit = 10,
        } = query;

        // Release expired claims before listing
        await this.releaseExpiredClaims();

        const where: any = {};

        // Status filter
        if (resubmitted) {
            // Resubmitted = PENDING products that have a prior rejection (rejectedAt is set)
            where.status = ProductStatus.PENDING;
            where.rejectedAt = { not: null };
        } else if (status) {
            where.status = status;
        } else {
            // Default: exclude DRAFT and DELETED
            where.status = { notIn: [ProductStatus.DRAFT, ProductStatus.DELETED] };
        }

        if (productType) where.productType = productType;
        if (sellerId) where.sellerId = sellerId;
        if (myClaims) where.claimedBy = adminId;

        const andConditions: any[] = [];

        if (search) {
            andConditions.push({
                OR: [
                    { title: { contains: search, mode: 'insensitive' } },
                    { productId: { contains: search, mode: 'insensitive' } },
                    { seller: { store: { storeName: { contains: search, mode: 'insensitive' } } } },
                ],
            });
        }

        if (startDate || endDate) {
            const dateFilter: any = {};
            if (startDate) dateFilter.gte = new Date(startDate);
            if (endDate) dateFilter.lte = new Date(endDate);
            andConditions.push({ submittedAt: dateFilter });
        }

        if (andConditions.length > 0) where.AND = andConditions;

        const [total, products] = await Promise.all([
            this.prisma.product.count({ where }),
            this.prisma.product.findMany({
                where,
                select: {
                    id: true,
                    productId: true,
                    productType: true,
                    title: true,
                    status: true,
                    claimedBy: true,
                    claimedAt: true,
                    rejectedAt: true,
                    submittedAt: true,
                    approvedAt: true,
                    createdAt: true,
                    images: {
                        where: { isPrimary: true },
                        take: 1,
                        select: {
                            mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
                        },
                    },
                    variableProduct: {
                        select: {
                            variantLevels: {
                                orderBy: { sortOrder: 'asc' as const },
                                take: 1,
                                select: {
                                    options: {
                                        orderBy: { sortOrder: 'asc' as const },
                                        take: 1,
                                        select: {
                                            images: {
                                                where: { isPrimary: true },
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
                    wholesaleVariableProduct: {
                        select: {
                            variantLevels: {
                                orderBy: { sortOrder: 'asc' as const },
                                take: 1,
                                select: {
                                    options: {
                                        orderBy: { sortOrder: 'asc' as const },
                                        take: 1,
                                        select: {
                                            images: {
                                                where: { isPrimary: true },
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
                    seller: {
                        select: {
                            id: true,
                            partnerId: true,
                            email: true,
                            mobile: true,
                            store: { select: { storeName: true } },
                        },
                    },
                },
                orderBy: { submittedAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);

        const items = products.map((p) => ({
            id: p.id,
            productId: p.productId,
            productType: p.productType,
            title: p.title,
            thumbnail: (() => {
                const productImg = p.images[0]?.mediaFile;
                if (productImg) return productImg.thumbnailUrl ?? productImg.s3Url ?? null;
                const optionImg =
                    (p as any).variableProduct?.variantLevels?.[0]?.options?.[0]?.images?.[0]?.mediaFile ??
                    (p as any).wholesaleVariableProduct?.variantLevels?.[0]?.options?.[0]?.images?.[0]?.mediaFile;
                if (optionImg) return optionImg.thumbnailUrl ?? optionImg.s3Url ?? null;
                return null;
            })(),
            status: p.status,
            isResubmission: p.status === ProductStatus.PENDING && p.rejectedAt !== null,
            claimedBy: p.claimedBy,
            claimedAt: p.claimedAt,
            seller: {
                id: p.seller.id,
                partnerId: p.seller.partnerId,
                email: p.seller.email,
                mobile: p.seller.mobile,
                storeName: p.seller.store?.storeName ?? null,
            },
            submittedAt: p.submittedAt,
            approvedAt: p.approvedAt,
            createdAt: p.createdAt,
        }));

        return {
            data: items,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    // ─── Get Status Counts ───────────────────────────────────────────────────

    async getStatusCounts(adminId: string) {
        const [pending, underReview, rejected, resubmitted, approved, violations] =
            await Promise.all([
                this.prisma.product.count({
                    where: { status: ProductStatus.PENDING, rejectedAt: null },
                }),
                this.prisma.product.count({ where: { status: ProductStatus.UNDER_REVIEW } }),
                this.prisma.product.count({ where: { status: ProductStatus.REJECTED } }),
                this.prisma.product.count({
                    where: { status: ProductStatus.PENDING, rejectedAt: { not: null } },
                }),
                this.prisma.product.count({ where: { status: ProductStatus.APPROVED } }),
                this.prisma.product.count({ where: { status: ProductStatus.VIOLATION } }),
            ]);

        return { pending, underReview, rejected, resubmitted, approved, violations };
    }

    // ─── Get Product Detail ──────────────────────────────────────────────────

    /**
     * Returns full product detail for admin review.
     * Auto-claims the product if status is PENDING and canClaim is true.
     */
    async getProductDetail(productId: string, adminId: string, canClaim: boolean) {
        // Find by productId (PR1000000001) or internal id
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId }, { id: productId }],
                status: { notIn: [ProductStatus.DRAFT] },
            },
            include: FULL_PRODUCT_INCLUDE,
        });

        if (!product) throw new NotFoundException('Product not found');

        // Auto-claim if PENDING and no one else has it
        if (product.status === ProductStatus.PENDING && canClaim) {
            const alreadyClaimedByOther =
                product.claimedBy && product.claimedBy !== adminId;

            if (!alreadyClaimedByOther) {
                await this.prisma.product.update({
                    where: { id: product.id },
                    data: {
                        status: ProductStatus.UNDER_REVIEW,
                        claimedBy: adminId,
                        claimedAt: new Date(),
                    },
                });

                await this.logProductVersion(
                    product.id,
                    ProductChangeType.SUBMITTED, // reuse closest type; represents "picked up for review"
                    adminId,
                    ChangedByType.ADMIN,
                    'Admin started review',
                    { status: ProductStatus.UNDER_REVIEW },
                );

                // Re-fetch after update
                return this.fetchAndFormatProduct(product.id);
            }
        }

        const base = this.formatProductDetail(product as any);
        base.fieldDecisions = base.fieldDecisions
            ? this.enrichFieldDecisions(base.fieldDecisions, base)
            : this.buildDefaultFieldDecisions(base);
        const rejectionReasonsMap = await this.buildRejectionReasonsMap(
            (product as any).fieldDecisions,
            (product as any).rejectionReasons ?? [],
        );
        return { ...base, rejectionReasonsMap };
    }

    // ─── Get Product History ─────────────────────────────────────────────────

    async getProductHistory(productId: string) {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            select: { id: true, productId: true, title: true },
        });

        if (!product) throw new NotFoundException('Product not found');

        const versions = await this.prisma.productVersion.findMany({
            where: { productId: product.id },
            orderBy: { createdAt: 'asc' },
            select: {
                id: true,
                versionId: true,
                versionNumber: true,
                changeType: true,
                changeDescription: true,
                changedBy: true,
                changedByType: true,
                adminNotes: true,
                createdAt: true,
            },
        });

        return {
            productId: product.productId,
            title: product.title,
            history: versions,
        };
    }

    // ─── Claim Product ───────────────────────────────────────────────────────

    async claimProduct(productId: string, adminId: string) {
        // Check active claims limit
        const activeClaimsCount = await this.prisma.product.count({
            where: {
                claimedBy: adminId,
                claimedAt: { gte: new Date(Date.now() - CLAIM_TIMEOUT_HOURS * 3600 * 1000) },
            },
        });

        if (activeClaimsCount >= MAX_ACTIVE_CLAIMS) {
            throw new BadRequestException(
                `You have reached the maximum of ${MAX_ACTIVE_CLAIMS} active claims. Complete or release some first.`,
            );
        }

        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            select: { id: true, productId: true, status: true, claimedBy: true, claimedAt: true },
        });

        if (!product) throw new NotFoundException('Product not found');

        if (
            product.status !== ProductStatus.PENDING &&
            product.status !== ProductStatus.UNDER_REVIEW
        ) {
            throw new BadRequestException(
                `Cannot claim product with status: ${product.status}`,
            );
        }

        // Block if already claimed by another (and not expired)
        if (product.claimedBy && product.claimedBy !== adminId && product.claimedAt) {
            const expired =
                Date.now() - product.claimedAt.getTime() > CLAIM_TIMEOUT_HOURS * 3600 * 1000;
            if (!expired) {
                throw new ConflictException('Product is already under review by another admin');
            }
        }

        await this.prisma.product.update({
            where: { id: product.id },
            data: {
                status: ProductStatus.UNDER_REVIEW,
                claimedBy: adminId,
                claimedAt: new Date(),
            },
        });

        await this.logProductVersion(
            product.id,
            ProductChangeType.SUBMITTED,
            adminId,
            ChangedByType.ADMIN,
            'Product claimed for review',
            { status: ProductStatus.UNDER_REVIEW },
        );

        return { success: true, message: 'Product claimed for review' };
    }

    // ─── Release Product ─────────────────────────────────────────────────────

    async releaseProduct(productId: string, adminId: string, isSuperAdmin: boolean) {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            select: { id: true, status: true, claimedBy: true },
        });

        if (!product) throw new NotFoundException('Product not found');

        if (product.status !== ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException('Product is not currently under review');
        }

        if (!isSuperAdmin && product.claimedBy !== adminId) {
            throw new ForbiddenException('You can only release products you have claimed');
        }

        await this.prisma.product.update({
            where: { id: product.id },
            data: {
                status: ProductStatus.PENDING,
                claimedBy: null,
                claimedAt: null,
            },
        });

        await this.logProductVersion(
            product.id,
            ProductChangeType.EDITED,
            adminId,
            ChangedByType.ADMIN,
            'Product released back to queue',
            { status: ProductStatus.PENDING },
        );

        return { success: true, message: 'Product released back to review queue' };
    }

    // ─── Review Product ──────────────────────────────────────────────────────

    async reviewProduct(productId: string, dto: ReviewProductDto, adminId: string) {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            include: {
                brand: true,
                variableProduct: {
                    select: {
                        changeTitleWithVariant: true,
                        variants: { select: { id: true, isEnabled: true } },
                    },
                },
            },
        });

        if (!product) throw new NotFoundException('Product not found');

        if (product.status !== ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException(
                `Product must be UNDER_REVIEW to be reviewed. Current status: ${product.status}`,
            );
        }

        if (product.claimedBy && product.claimedBy !== adminId) {
            throw new ForbiddenException('Product is claimed by another admin');
        }

        // Validate required field decisions per product type
        this.validateRequiredFields(product.productType, dto, product);

        // Collect and validate variant title EDIT_AND_APPROVE entries (VARIABLE only)
        const variantTitleEdits: Array<{ variantId: string; editedValue: string }> = [];
        if (dto.variantCombinationDecisions && product.productType === ProductType.VARIABLE) {
            const validVariantIds = new Set(
                (product.variableProduct?.variants ?? []).map((v: any) => v.id),
            );
            for (const [variantId, combo] of Object.entries(dto.variantCombinationDecisions)) {
                const titleDecision = (combo as any).title;
                if (titleDecision?.status === 'EDIT_AND_APPROVE') {
                    if (!product.variableProduct?.changeTitleWithVariant) {
                        throw new BadRequestException(
                            'EDIT_AND_APPROVE on variant title requires changeTitleWithVariant to be enabled on this product',
                        );
                    }
                    if (!validVariantIds.has(variantId)) {
                        throw new BadRequestException(
                            `Variant ${variantId} does not belong to this product`,
                        );
                    }
                    const editedValue = titleDecision.editedValue?.trim();
                    if (!editedValue) {
                        throw new BadRequestException(
                            `editedValue is required for EDIT_AND_APPROVE on variant title (variantId: ${variantId})`,
                        );
                    }
                    variantTitleEdits.push({ variantId, editedValue });
                }
            }
        }

        // Determine overall result
        const allDecisions = this.collectAllDecisions(dto);
        const hasRejection = allDecisions.some((d) => d.status === 'REJECTED');

        // adminDecision = what the admin chose (APPROVED or REJECTED).
        // finalStatus   = the product's actual landing status after approval:
        //   - SINGLE with availability=false  → INACTIVE
        //   - VARIABLE with all isEnabled=false → INACTIVE
        //   - Everything else                 → same as adminDecision
        const adminDecision = hasRejection ? ProductStatus.REJECTED : ProductStatus.APPROVED;
        const finalStatus   = this.resolvePostApprovalStatus(adminDecision, product);

        const now = new Date();

        const result = await this.prisma.$transaction(async (tx) => {
            const productUpdate: any = {
                status: finalStatus,
                fieldDecisions: dto as any,
                reviewedBy: adminId,
                reviewedAt: now,
                reviewNotes: dto.adminNotes ?? null,
                claimedBy: null,
                claimedAt: null,
            };

            if (adminDecision === ProductStatus.APPROVED) {
                // Admin approved — set timestamps regardless of INACTIVE/APPROVED landing.
                productUpdate.approvedAt = now;
                productUpdate.publishedAt = now;
                productUpdate.rejectedAt = null;
                productUpdate.rejectionReasons = [];
                productUpdate.rejectionCustomReason = null;
            } else {
                productUpdate.rejectedAt = now;
                // Collect all rejection reason IDs for top-level storage
                const allRejectionIds = allDecisions
                    .filter((d) => d.status === 'REJECTED')
                    .flatMap((d) => d.rejectionReasonIds ?? []);
                productUpdate.rejectionReasons = allRejectionIds;
                productUpdate.rejectionCustomReason =
                    allDecisions.find((d) => d.customReason)?.customReason ?? null;
            }

            // ── Title: EDIT_AND_APPROVE ────────────────────────────────────────
            if (dto.title.status === 'EDIT_AND_APPROVE') {
                if (!dto.title.editedValue?.trim()) {
                    throw new BadRequestException('editedValue is required for EDIT_AND_APPROVE on title');
                }
                productUpdate.title = dto.title.editedValue.trim();
                productUpdate.titleLower = dto.title.editedValue.trim().toLowerCase();
            }

            // ── Brand: APPROVE (create pending brand) or EDIT_AND_APPROVE ─────
            if (dto.brand.status === 'APPROVED' && product.isBrandPending && product.pendingBrandName) {
                const brandName = product.pendingBrandName;
                const existingBrand = await tx.brand.findUnique({ where: { name: brandName } });
                if (existingBrand) {
                    productUpdate.brandId = existingBrand.id;
                } else {
                    const newBrand = await tx.brand.create({ data: { name: brandName, isActive: true } });
                    productUpdate.brandId = newBrand.id;
                }
                productUpdate.isBrandPending = false;
                productUpdate.pendingBrandName = null;
                productUpdate.brandName = null;
            }

            if (dto.brand.status === 'EDIT_AND_APPROVE') {
                if (!product.isBrandPending) {
                    throw new BadRequestException('EDIT_AND_APPROVE for brand is only supported when the seller submitted a pending brand');
                }
                if (!dto.brand.editedValue?.trim()) {
                    throw new BadRequestException('editedValue is required for EDIT_AND_APPROVE on brand');
                }
                const correctedValue = dto.brand.editedValue.trim();
                // Accept either a brand ID (selected from dropdown) or a brand name (typed correction).
                // Try ID first → case-insensitive name → create new.
                let targetBrand = await tx.brand.findUnique({ where: { id: correctedValue } });
                if (!targetBrand) targetBrand = await tx.brand.findFirst({ where: { name: { equals: correctedValue, mode: 'insensitive' } } });
                if (!targetBrand) targetBrand = await tx.brand.create({ data: { name: correctedValue, isActive: true } });
                productUpdate.brandId = targetBrand.id;
                productUpdate.isBrandPending = false;
                productUpdate.pendingBrandName = null;
                productUpdate.brandName = null;
            }

            // ── Category: EDIT_AND_APPROVE ─────────────────────────────────────
            if (dto.category.status === 'EDIT_AND_APPROVE') {
                if (!dto.category.editedValue?.trim()) {
                    throw new BadRequestException('editedValue is required for EDIT_AND_APPROVE on category');
                }
                const categoryId = dto.category.editedValue.trim();
                const category = await tx.category.findUnique({ where: { id: categoryId } });
                if (!category) {
                    throw new BadRequestException('Invalid category ID for EDIT_AND_APPROVE');
                }
                if (!category.isActive) {
                    throw new BadRequestException('Category is not active');
                }
                if (category.level !== 3) {
                    throw new BadRequestException('Category must be a level-3 (leaf) category');
                }
                productUpdate.categoryLevel3Id = categoryId;
                productUpdate.categoryLevel1Id = null;
                productUpdate.categoryLevel2Id = null;
            }

            const updated = await tx.product.update({
                where: { id: product.id },
                data: productUpdate,
            });

            // ── Variant title EDIT_AND_APPROVE ────────────────────────────────
            for (const { variantId, editedValue } of variantTitleEdits) {
                await tx.productVariant.update({
                    where: { id: variantId },
                    data: { customTitle: editedValue },
                });
            }

            // Log version
            await this.logProductVersionTx(
                tx,
                product.id,
                adminDecision === ProductStatus.APPROVED
                    ? ProductChangeType.APPROVED
                    : ProductChangeType.REJECTED,
                adminId,
                ChangedByType.ADMIN,
                adminDecision === ProductStatus.APPROVED
                    ? 'Admin approved product'
                    : 'Admin rejected product',
                { status: finalStatus, fieldDecisions: dto, adminNotes: dto.adminNotes },
                dto.adminNotes,
            );

            return {
                success: true,
                overallStatus: finalStatus,
                message:
                    adminDecision === ProductStatus.APPROVED
                        ? 'Product approved successfully'
                        : 'Product rejected. Seller has been notified.',
                productId: updated.productId,
            };
        });

        // Notify cart validation after transaction commits
        if (adminDecision === ProductStatus.APPROVED) {
            await this.cartValidationQueue.add('product-available', { productId: product.id });
        } else {
            await this.cartValidationQueue.add('product-unavailable', { productId: product.id });
        }

        return result;
    }

    // ─── Reject For Violation ────────────────────────────────────────────────

    async rejectForViolation(productId: string, dto: RejectForViolationDto, adminId: string) {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            select: { id: true, productId: true, status: true, claimedBy: true },
        });

        if (!product) throw new NotFoundException('Product not found');

        // Violation can be applied from UNDER_REVIEW or APPROVED
        const allowedStatuses: ProductStatus[] = [
            ProductStatus.UNDER_REVIEW,
            ProductStatus.APPROVED,
            ProductStatus.PENDING,
        ];
        if (!allowedStatuses.includes(product.status)) {
            throw new BadRequestException(
                `Cannot reject for violation from status: ${product.status}`,
            );
        }

        const now = new Date();

        await this.prisma.product.update({
            where: { id: product.id },
            data: {
                status: ProductStatus.VIOLATION,
                reviewedBy: adminId,
                reviewedAt: now,
                rejectedAt: now,
                reviewNotes: dto.adminNotes ?? null,
                rejectionReasons: dto.rejectionReasonIds ?? [],
                rejectionCustomReason: dto.customReason ?? null,
                claimedBy: null,
                claimedAt: null,
            },
        });

        await this.logProductVersion(
            product.id,
            ProductChangeType.DELETED, // closest available; VIOLATION not in enum
            adminId,
            ChangedByType.ADMIN,
            'Product rejected for policy violation',
            { status: ProductStatus.VIOLATION, rejectionReasonIds: dto.rejectionReasonIds },
            dto.adminNotes,
        );

        await this.cartValidationQueue.add('product-hard-remove', { productId: product.id });

        return {
            success: true,
            message: 'Product has been marked as a violation',
            productId: product.productId,
        };
    }

    // ─── Private Helpers ─────────────────────────────────────────────────────

    private async fetchAndFormatProduct(id: string) {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: FULL_PRODUCT_INCLUDE,
        });
        const base = this.formatProductDetail(product as any);

        // Enrich fieldDecisions with the actual product values so the frontend
        // can display what was approved/rejected without cross-referencing.
        base.fieldDecisions = base.fieldDecisions
            ? this.enrichFieldDecisions(base.fieldDecisions, base)
            : this.buildDefaultFieldDecisions(base);

        const rejectionReasonsMap = await this.buildRejectionReasonsMap(
            product?.fieldDecisions,
            (product as any)?.rejectionReasons ?? [],
        );
        return { ...base, rejectionReasonsMap };
    }

    /**
     * Merges the stored fieldDecisions (status + rejection reasons) with the
     * actual product values so each decision node becomes:
     *   { status, value, rejectionReasonIds?, customReason?, editedValue? }
     */
    private enrichFieldDecisions(fd: any, f: any): any {
        if (!fd) return fd;

        const enrich = (decision: any, value: any) =>
            decision ? { ...decision, value } : decision;

        const result: any = { ...fd };

        // ── Flat common fields ────────────────────────────────────────────────
        if (result.title !== undefined)
            result.title = enrich(result.title, f.title);
        if (result.brand !== undefined)
            result.brand = enrich(result.brand, f.isBrandPending
                ? { name: f.pendingBrandName, isPending: true }
                : f.brand);
        if (result.condition !== undefined)
            result.condition = enrich(result.condition, f.condition);
        if (result.category !== undefined)
            result.category = enrich(result.category, f.category);
        if (result.images !== undefined)
            result.images = enrich(result.images, f.images);
        if (result.video !== undefined)
            result.video = enrich(result.video, f.video);
        if (result.highlights !== undefined)
            result.highlights = enrich(result.highlights, f.highlights);
        if (result.specifications !== undefined)
            result.specifications = enrich(result.specifications, f.specifications);
        if (result.overview !== undefined)
            result.overview = enrich(result.overview, f.overview);
        if (result.whatInBox !== undefined)
            result.whatInBox = enrich(result.whatInBox, f.whatInBox);
        if (result.freeItems !== undefined)
            result.freeItems = enrich(result.freeItems, f.freeItems);
        if (result.warranty !== undefined)
            result.warranty = enrich(result.warranty, {
                warrantyType: f.warrantyType,
                warrantyPeriod: f.warrantyPeriod,
                warrantyUnit: f.warrantyUnit,
                warrantyPolicy: f.warrantyPolicy,
            });
        if (result.sizeGuide !== undefined)
            result.sizeGuide = enrich(result.sizeGuide, f.sizeGuide);

        // ── Type-specific flat fields ─────────────────────────────────────────
        const sp = f.singleProduct;
        const wsp = f.wholesaleSingleProduct;
        const wvp = f.wholesaleVariableProduct;

        if (result.price !== undefined && sp)
            result.price = enrich(result.price, sp.price);

        if (result.priceTier !== undefined)
            result.priceTier = enrich(result.priceTier, wsp?.priceTiers ?? wvp?.priceTiers ?? null);

        if (result.package !== undefined) {
            let pkg: any = null;
            if (sp) pkg = { weight: sp.packageWeight, length: sp.packageLength, width: sp.packageWidth, height: sp.packageHeight };
            else if (wsp) pkg = { weight: wsp.packageWeight, length: wsp.packageLength, width: wsp.packageWidth, height: wsp.packageHeight };
            result.package = enrich(result.package, pkg);
        }

        // ── Variant level decisions ───────────────────────────────────────────
        if (result.variantLevelDecisions) {
            const vp = f.variableProduct ?? wvp;
            const levelsById: Record<string, any> = {};
            for (const level of vp?.variantLevels ?? []) levelsById[level.id] = level;

            result.variantLevelDecisions = Object.fromEntries(
                Object.entries(result.variantLevelDecisions).map(([levelId, decision]: [string, any]) => {
                    const level = levelsById[levelId];
                    return [levelId, enrich(decision, { name: level?.name ?? null })];
                }),
            );
        }

        // ── Variant option media decisions ────────────────────────────────────
        if (result.variantOptionMediaDecisions) {
            const vp = f.variableProduct ?? wvp;
            const optionsById: Record<string, any> = {};
            for (const level of vp?.variantLevels ?? []) {
                for (const opt of level.options ?? []) optionsById[opt.id] = opt;
            }

            result.variantOptionMediaDecisions = Object.fromEntries(
                Object.entries(result.variantOptionMediaDecisions).map(([optId, decision]: [string, any]) => {
                    const opt = optionsById[optId];
                    const enriched: any = { ...decision };
                    if (enriched.images !== undefined)
                        enriched.images = enrich(enriched.images, opt?.images ?? []);
                    if (enriched.video !== undefined)
                        enriched.video = enrich(enriched.video, opt?.video ?? null);
                    return [optId, enriched];
                }),
            );
        }

        // ── Variant combination decisions ─────────────────────────────────────
        if (result.variantCombinationDecisions) {
            const variantsById: Record<string, any> = {};
            for (const v of f.variableProduct?.variants ?? []) variantsById[v.id] = v;
            for (const v of wvp?.variants ?? []) variantsById[v.id] = v;

            result.variantCombinationDecisions = Object.fromEntries(
                Object.entries(result.variantCombinationDecisions).map(([varId, combo]: [string, any]) => {
                    const v = variantsById[varId];
                    const enriched: any = { ...combo };

                    if (enriched.title !== undefined)
                        enriched.title = enrich(enriched.title, v?.customTitle ?? null);
                    if (enriched.highlights !== undefined)
                        enriched.highlights = enrich(enriched.highlights, v?.customHighlights ?? []);
                    if (enriched.specifications !== undefined)
                        enriched.specifications = enrich(enriched.specifications, v?.customSpecifications ?? null);
                    if (enriched.overview !== undefined)
                        enriched.overview = enrich(enriched.overview, v?.customOverview ?? null);
                    if (enriched.whatInBox !== undefined)
                        enriched.whatInBox = enrich(enriched.whatInBox, v?.customWhatInBox ?? null);
                    if (enriched.freeItems !== undefined)
                        enriched.freeItems = enrich(enriched.freeItems, v?.customFreeItems ?? null);
                    if (enriched.price !== undefined)
                        enriched.price = enrich(enriched.price, v?.price ?? null);
                    if (enriched.package !== undefined)
                        enriched.package = enrich(enriched.package, v ? {
                            weight: v.packageWeight,
                            length: v.packageLength,
                            width: v.packageWidth,
                            height: v.packageHeight,
                        } : null);

                    return [varId, enriched];
                }),
            );
        }

        return result;
    }

    /**
     * Builds a fieldDecisions object with only `value` (no status) for products
     * that have not yet been reviewed (PENDING / UNDER_REVIEW).
     * Produces the same structure as enrichFieldDecisions so the frontend
     * always gets a consistent shape regardless of review state.
     */
    private buildDefaultFieldDecisions(f: any): any {
        const field = (value: any) => ({ value });

        const result: any = {
            title:          field(f.title),
            brand:          field(f.isBrandPending ? { name: f.pendingBrandName, isPending: true } : f.brand),
            condition:      field(f.condition),
            category:       field(f.category),
            images:         field(f.images),
            highlights:     field(f.highlights),
            specifications: field(f.specifications),
            overview:       field(f.overview),
            whatInBox:      field(f.whatInBox),
            warranty:       field({
                warrantyType:   f.warrantyType,
                warrantyPeriod: f.warrantyPeriod,
                warrantyUnit:   f.warrantyUnit,
                warrantyPolicy: f.warrantyPolicy,
            }),
        };

        // Optional flat fields — only include when the product actually has them
        if (f.video !== null)     result.video     = field(f.video);
        if (f.freeItems !== null) result.freeItems = field(f.freeItems);
        if (f.sizeGuide !== null) result.sizeGuide = field(f.sizeGuide);

        const sp  = f.singleProduct;
        const wsp = f.wholesaleSingleProduct;
        const vp  = f.variableProduct;
        const wvp = f.wholesaleVariableProduct;

        // ── SINGLE ────────────────────────────────────────────────────────────
        if (sp) {
            result.price   = field(sp.price);
            result.package = field({ weight: sp.packageWeight, length: sp.packageLength, width: sp.packageWidth, height: sp.packageHeight });
        }

        // ── WHOLESALE_SINGLE ──────────────────────────────────────────────────
        if (wsp) {
            result.priceTier = field(wsp.priceTiers);
            result.package   = field({ weight: wsp.packageWeight, length: wsp.packageLength, width: wsp.packageWidth, height: wsp.packageHeight });
        }

        // ── WHOLESALE_VARIABLE (product-level price tiers) ────────────────────
        if (wvp) {
            result.priceTier = field(wvp.priceTiers);
        }

        // ── VARIABLE / WHOLESALE_VARIABLE — per-variant decisions ─────────────
        if (vp || wvp) {
            const product = vp ?? wvp;

            // One entry per variant level
            result.variantLevelDecisions = Object.fromEntries(
                (product.variantLevels ?? []).map((level: any) => [
                    level.id,
                    field({ name: level.name }),
                ]),
            );

            // One entry per option that has media (images and/or video)
            const optMediaDecisions: Record<string, any> = {};
            for (const level of product.variantLevels ?? []) {
                for (const opt of level.options ?? []) {
                    if (opt.hasImages || opt.video) {
                        const entry: any = {};
                        if (opt.hasImages) entry.images = field(opt.images);
                        if (opt.video)     entry.video  = field(opt.video);
                        optMediaDecisions[opt.id] = entry;
                    }
                }
            }
            if (Object.keys(optMediaDecisions).length > 0) {
                result.variantOptionMediaDecisions = optMediaDecisions;
            }

            // One entry per SKU combination
            if (vp) {
                result.variantCombinationDecisions = Object.fromEntries(
                    (vp.variants ?? []).map((v: any) => {
                        const combo: any = {};
                        if (vp.changeTitleWithVariant)  combo.title = field(v.customTitle);
                        if (v.hasCustomInfo) {
                            combo.highlights     = field(v.customHighlights);
                            combo.specifications = field(v.customSpecifications);
                            combo.overview       = field(v.customOverview);
                            if (v.customWhatInBox !== null) combo.whatInBox  = field(v.customWhatInBox);
                            if (v.customFreeItems !== null) combo.freeItems  = field(v.customFreeItems);
                        }
                        combo.price   = field(v.price);
                        combo.package = field({ weight: v.packageWeight, length: v.packageLength, width: v.packageWidth, height: v.packageHeight });
                        return [v.id, combo];
                    }),
                );
            }

            if (wvp) {
                result.variantCombinationDecisions = Object.fromEntries(
                    (wvp.variants ?? []).map((v: any) => [
                        v.id,
                        { package: field({ weight: v.packageWeight, length: v.packageLength, width: v.packageWidth, height: v.packageHeight }) },
                    ]),
                );
            }
        }

        return result;
    }

    private formatProductDetail(product: any) {
        const base = {
            id: product.id,
            productId: product.productId,
            productType: product.productType,
            status: product.status,
            availability: product.availability,
            isResubmission:
                product.status === ProductStatus.PENDING && product.rejectedAt !== null,

            // Claim
            claimedBy: product.claimedBy,
            claimedAt: product.claimedAt,

            // Review
            fieldDecisions: product.fieldDecisions,
            reviewedBy: product.reviewedBy,
            reviewedAt: product.reviewedAt,
            reviewNotes: product.reviewNotes,
            rejectionReasons: product.rejectionReasons,
            rejectionCustomReason: product.rejectionCustomReason,

            // Seller & Store
            seller: product.seller
                ? {
                    id: product.seller.id,
                    partnerId: product.seller.partnerId,
                    email: product.seller.email,
                    mobile: product.seller.mobile,
                    storeName: product.seller.store?.storeName ?? null,
                }
                : null,

            // Timestamps
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            submittedAt: product.submittedAt,
            approvedAt: product.approvedAt,
            rejectedAt: product.rejectedAt,
            lastEditedAt: product.lastEditedAt,

            // Basics
            title: product.title,
            condition: product.condition,
            brand: product.brand
                ? { id: product.brand.id, name: product.brand.name }
                : null,
            isBrandPending: product.isBrandPending,
            pendingBrandName: product.pendingBrandName,
            brandName: product.brandName,
            category: (() => {
                const l3 = product.categoryLevel3 ?? null;
                const l2Direct = product.categoryLevel2 ?? null;
                const l1Direct = product.categoryLevel1 ?? null;

                // Derive level2 / level1 from the level3 parent chain when not stored directly
                const l2 = l2Direct ?? l3?.parent ?? null;
                const l1 = l1Direct ?? l3?.parent?.parent ?? null;

                return {
                    level1: l1 ? { id: l1.id, name: l1.name } : null,
                    level2: l2 ? { id: l2.id, name: l2.name } : null,
                    level3: l3 ? { id: l3.id, name: l3.name } : null,
                };
            })(),

            // Media
            images: (product.images ?? []).map((img: any) => ({
                id: img.id,
                sortOrder: img.sortOrder,
                isPrimary: img.isPrimary,
                url: img.mediaFile?.s3Url ?? null,
                thumbnailUrl: img.mediaFile?.thumbnailUrl ?? null,
            })),
            video: this.formatVideo(product),
            hasSizeGuide: product.hasSizeGuide,
            sizeGuide: product.sizeGuideImage
                ? { id: product.sizeGuideImage.id, url: product.sizeGuideImage.s3Url }
                : null,

            // Product Info (common)
            highlights: product.highlights ?? [],
            specifications: product.specifications ?? null,
            overview: product.overview,
            whatInBox: product.whatInBox ?? null,
            freeItems: product.freeItems ?? null,

            // Warranty
            warrantyType: product.warrantyType,
            warrantyPeriod: product.warrantyPeriod,
            warrantyUnit: product.warrantyUnit,
            warrantyPolicy: product.warrantyPolicy,

            // Import / Shipping
            isImported: product.isImported,
            importCountry: product.importCountry
                ? { id: product.importCountry.id, name: product.importCountry.name }
                : null,
            estimatedShippingDays: product.estimatedShippingDays,

            // SEO
            metaTitle: product.metaTitle,
            metaDescription: product.metaDescription,
            searchKeywords: product.searchKeywords ?? [],

            // Type-specific (null for non-matching types)
            singleProduct: product.singleProduct
                ? this.formatSingleProduct(product.singleProduct)
                : null,
            variableProduct: product.variableProduct
                ? this.formatVariableProduct(product.variableProduct, product.fieldDecisions)
                : null,
            wholesaleSingleProduct: product.wholesaleSingleProduct
                ? this.formatWholesaleSingleProduct(product.wholesaleSingleProduct)
                : null,
            wholesaleVariableProduct: product.wholesaleVariableProduct
                ? this.formatWholesaleVariableProduct(product.wholesaleVariableProduct, product.fieldDecisions)
                : null,
        };

        return base;
    }

    private formatVideo(product: any) {
        if (!product.videoType) return null;
        return {
            type: product.videoType,
            url: product.videoUrl ?? null,
            file: product.videoFile
                ? { id: product.videoFile.id, url: product.videoFile.s3Url }
                : null,
        };
    }

    private formatSingleProduct(sp: any) {
        return {
            price: sp.price?.toString(),
            hasOfferPrice: sp.hasOfferPrice,
            offerPrice: sp.offerPrice?.toString() ?? null,
            offerValidFrom: sp.offerValidFrom,
            offerValidTo: sp.offerValidTo,
            stock: sp.stock,
            lowStockThreshold: sp.lowStockThreshold,
            hasPurchaseLimit: sp.hasPurchaseLimit,
            purchaseLimit: sp.purchaseLimit,
            hasSellerSku: sp.hasSellerSku,
            sellerSku: sp.sellerSku,
            packageWeight: sp.packageWeight?.toString(),
            packageLength: sp.packageLength?.toString(),
            packageWidth: sp.packageWidth?.toString(),
            packageHeight: sp.packageHeight?.toString(),
        };
    }

    private formatVariableProduct(vp: any, fieldDecisions: any = null) {
        const levelDecisions = fieldDecisions?.variantLevelDecisions ?? {};
        const optionMediaDecisions = fieldDecisions?.variantOptionMediaDecisions ?? {};
        const combinationDecisions = fieldDecisions?.variantCombinationDecisions ?? {};

        return {
            id: vp.id,
            changeTitleWithVariant: vp.changeTitleWithVariant,
            imageBearingLevelId: vp.imageBearingLevelId ?? null,

            // ── Common / Default values ("Apply To All Variants") ─────────────
            defaultPrice: vp.defaultPrice?.toString() ?? null,
            defaultOfferPrice: vp.defaultOfferPrice?.toString() ?? null,
            defaultOfferValidFrom: vp.defaultOfferValidFrom ?? null,
            defaultOfferValidTo: vp.defaultOfferValidTo ?? null,
            defaultStock: vp.defaultStock,
            defaultPurchaseLimit: vp.defaultPurchaseLimit ?? null,
            defaultSellerSku: vp.defaultSellerSku ?? null,
            defaultPackageWeight: vp.defaultPackageWeight?.toString() ?? null,
            defaultPackageLength: vp.defaultPackageLength?.toString() ?? null,
            defaultPackageWidth: vp.defaultPackageWidth?.toString() ?? null,
            defaultPackageHeight: vp.defaultPackageHeight?.toString() ?? null,

            // ── Variants Tab ─────────────────────────────────────────────────
            variantLevels: (vp.variantLevels ?? []).map((level: any) => ({
                id: level.id,
                name: level.name,
                sortOrder: level.sortOrder,
                hasImages: level.hasImages,
                // Embedded level decision (from Variants tab) — null if not yet reviewed
                decision: levelDecisions[level.id] ?? null,
                options: (level.options ?? []).map((opt: any) => ({
                    id: opt.id,
                    name: opt.name,
                    sortOrder: opt.sortOrder,
                    // ── Media Tab per option ──────────────────────────────────
                    images: (opt.images ?? []).map((img: any) => ({
                        sortOrder: img.sortOrder,
                        url: img.mediaFile?.s3Url ?? null,
                        thumbnailUrl: img.mediaFile?.thumbnailUrl ?? null,
                    })),
                    hasImages: (opt.images ?? []).length > 0,
                    video: opt.videoFile ? { url: opt.videoFile.s3Url } : null,
                    // Embedded option media decision — null if not yet reviewed
                    mediaDecision: optionMediaDecisions[opt.id] ?? null,
                })),
            })),

            // ── Product Info Variant tab + Price & Stock Variant tab ──────────
            variants: (vp.variants ?? []).map((v: any, index: number) => ({
                id: v.id,
                variantNumber: index + 1, // 1-based for navigation dots in UI
                variantName: v.variantName,
                options: {
                    level1: v.level1Option ? { id: v.level1Option.id, name: v.level1Option.name } : null,
                    level2: v.level2Option ? { id: v.level2Option.id, name: v.level2Option.name } : null,
                    level3: v.level3Option ? { id: v.level3Option.id, name: v.level3Option.name } : null,
                },
                isEnabled: v.isEnabled,    // schema: isEnabled Boolean (seller can disable specific variants)
                // ── Product Info — Variant Info section ──────────────────────
                customTitle: v.customTitle ?? null,
                hasCustomInfo: v.hasCustomInfo,
                customHighlights: v.customHighlights ?? [],
                customSpecifications: v.customSpecifications ?? null,
                customOverview: v.customOverview ?? null,
                customWhatInBox: v.customWhatInBox ?? null,
                customFreeItems: v.customFreeItems ?? null,
                // ── Price & Stock — Variant section ──────────────────────────
                price: v.price?.toString(),
                offerPrice: v.offerPrice?.toString() ?? null,
                offerValidFrom: v.offerValidFrom ?? null,
                offerValidTo: v.offerValidTo ?? null,
                stock: v.stock,
                lowStockThreshold: v.lowStockThreshold,
                purchaseLimit: v.purchaseLimit ?? null,
                sellerSku: v.sellerSku ?? null,
                packageWeight: v.packageWeight?.toString(),
                packageLength: v.packageLength?.toString(),
                packageWidth: v.packageWidth?.toString(),
                packageHeight: v.packageHeight?.toString(),
                status: v.status,
                // Embedded combination decision — null if not yet reviewed
                // Contains: { title, highlights, specifications, overview, whatInBox, freeItems, price, package }
                decision: combinationDecisions[v.id] ?? null,
            })),
        };
    }

    private formatWholesaleSingleProduct(wsp: any) {
        return {
            discountType: wsp.discountType,
            minimumOrderQuantity: wsp.minimumOrderQuantity,
            priceTiers: wsp.priceTiers,
            stock: wsp.stock,
            lowStockThreshold: wsp.lowStockThreshold,
            hasSellerSku: wsp.hasSellerSku,
            sellerSku: wsp.sellerSku,
            packageWeight: wsp.packageWeight?.toString(),
            packageLength: wsp.packageLength?.toString(),
            packageWidth: wsp.packageWidth?.toString(),
            packageHeight: wsp.packageHeight?.toString(),
        };
    }

    private formatWholesaleVariableProduct(wvp: any, fieldDecisions: any = null) {
        const levelDecisions = fieldDecisions?.variantLevelDecisions ?? {};
        const optionMediaDecisions = fieldDecisions?.variantOptionMediaDecisions ?? {};
        const combinationDecisions = fieldDecisions?.variantCombinationDecisions ?? {};

        return {
            id: wvp.id,
            discountType: wvp.discountType,
            minimumOrderQuantity: wvp.minimumOrderQuantity,
            priceTiers: wvp.priceTiers,
            imageBearingLevelId: wvp.imageBearingLevelId ?? null,
            // Default values ("Apply To All Variants")
            defaultStock: wvp.defaultStock,
            defaultHasSellerSku: wvp.defaultHasSellerSku,
            defaultSellerSku: wvp.defaultSellerSku ?? null,
            defaultPackageWeight: wvp.defaultPackageWeight?.toString() ?? null,
            defaultPackageLength: wvp.defaultPackageLength?.toString() ?? null,
            defaultPackageWidth: wvp.defaultPackageWidth?.toString() ?? null,
            defaultPackageHeight: wvp.defaultPackageHeight?.toString() ?? null,

            // ── Variants Tab ─────────────────────────────────────────────────
            variantLevels: (wvp.variantLevels ?? []).map((level: any) => ({
                id: level.id,
                name: level.name,
                sortOrder: level.sortOrder,
                hasImages: level.hasImages,
                decision: levelDecisions[level.id] ?? null,
                options: (level.options ?? []).map((opt: any) => ({
                    id: opt.id,
                    name: opt.name,
                    sortOrder: opt.sortOrder,
                    images: (opt.images ?? []).map((img: any) => ({
                        sortOrder: img.sortOrder,
                        url: img.mediaFile?.s3Url ?? null,
                        thumbnailUrl: img.mediaFile?.thumbnailUrl ?? null,
                    })),
                    hasImages: (opt.images ?? []).length > 0,
                    video: opt.videoFile ? { url: opt.videoFile.s3Url } : null,
                    mediaDecision: optionMediaDecisions[opt.id] ?? null,
                })),
            })),

            // ── Price & Stock Variant tab (package only — price tiers are product-level) ──
            variants: (wvp.variants ?? []).map((v: any, index: number) => ({
                id: v.id,
                variantNumber: index + 1,
                variantName: v.variantName,
                options: {
                    level1: v.level1Option ? { id: v.level1Option.id, name: v.level1Option.name } : null,
                    level2: v.level2Option ? { id: v.level2Option.id, name: v.level2Option.name } : null,
                    level3: v.level3Option ? { id: v.level3Option.id, name: v.level3Option.name } : null,
                },
                availability: v.availability,   // schema field is `availability` not `isAvailable`
                stock: v.stock,
                lowStockThreshold: v.lowStockThreshold,
                hasSellerSku: v.hasSellerSku,
                sellerSku: v.sellerSku,
                packageWeight: v.packageWeight?.toString(),
                packageLength: v.packageLength?.toString(),
                packageWidth: v.packageWidth?.toString(),
                packageHeight: v.packageHeight?.toString(),
                status: v.status,
                // Embedded combination decision — for wholesale variable only contains { package }
                decision: combinationDecisions[v.id] ?? null,
            })),
        };
    }

    /**
     * Validates that all required field decisions are present for the product type.
     */
    private validateRequiredFields(
        productType: ProductType,
        dto: ReviewProductDto,
        product: { whatInBox: any; warrantyType: string },
    ) {
        const missing: string[] = [];

        // Common required for all types
        const commonRequired: (keyof ReviewProductDto)[] = [
            'title', 'brand', 'condition', 'category',
            'images', 'highlights', 'specifications', 'overview',
            // 'package' is NOT common — flat for SINGLE/WHOLESALE_SINGLE,
            // per-combination for VARIABLE/WHOLESALE_VARIABLE
        ];
        for (const field of commonRequired) {
            if (!dto[field]) missing.push(field);
        }

        // Conditionally required based on what the seller actually provided
        const whatInBoxItems = product.whatInBox as any[] | null;
        const hasWhatInBox = Array.isArray(whatInBoxItems) && whatInBoxItems.length > 0;
        if (hasWhatInBox && !dto.whatInBox) missing.push('whatInBox');
        if (product.warrantyType !== 'NO_WARRANTY' && !dto.warranty) missing.push('warranty');

        // Type-specific required fields
        if (productType === ProductType.SINGLE) {
            if (!dto.price) missing.push('price');
            if (!dto.package) missing.push('package');
        }

        if (productType === ProductType.WHOLESALE_SINGLE) {
            if (!dto.priceTier) missing.push('priceTier');
            if (!dto.package) missing.push('package');
        }

        if (productType === ProductType.VARIABLE) {
            if (!dto.variantLevelDecisions || Object.keys(dto.variantLevelDecisions).length === 0)
                missing.push('variantLevelDecisions');
            if (!dto.variantCombinationDecisions || Object.keys(dto.variantCombinationDecisions).length === 0)
                missing.push('variantCombinationDecisions');
        }

        if (productType === ProductType.WHOLESALE_VARIABLE) {
            if (!dto.priceTier) missing.push('priceTier');
            if (!dto.variantLevelDecisions || Object.keys(dto.variantLevelDecisions).length === 0)
                missing.push('variantLevelDecisions');
            if (!dto.variantCombinationDecisions || Object.keys(dto.variantCombinationDecisions).length === 0)
                missing.push('variantCombinationDecisions');
        }

        if (missing.length > 0) {
            throw new BadRequestException(
                `Missing required field decisions for ${productType}: ${missing.join(', ')}`,
            );
        }
    }

    private collectAllDecisions(dto: ReviewProductDto): FieldDecisionDto[] {
        const decisions: FieldDecisionDto[] = [];

        // Flat common fields
        const flatFields: (keyof ReviewProductDto)[] = [
            'title', 'brand', 'condition', 'category',
            'images', 'video',
            'highlights', 'specifications', 'overview', 'whatInBox',
            'freeItems', 'warranty', 'sizeGuide',
            'price', 'priceTier', 'package',
        ];
        for (const f of flatFields) {
            const d = dto[f] as FieldDecisionDto | undefined;
            if (d) decisions.push(d);
        }

        // Per variant LEVEL decisions (Variants tab)
        if (dto.variantLevelDecisions) {
            decisions.push(...Object.values(dto.variantLevelDecisions));
        }

        // Per option MEDIA decisions (Media tab)
        if (dto.variantOptionMediaDecisions) {
            for (const optDecision of Object.values(dto.variantOptionMediaDecisions)) {
                if (optDecision.images) decisions.push(optDecision.images);
                if (optDecision.video) decisions.push(optDecision.video);
            }
        }

        // Per combination decisions (Product Info Variant + Price & Stock Variant tabs)
        if (dto.variantCombinationDecisions) {
            for (const combo of Object.values(dto.variantCombinationDecisions)) {
                const comboFields: (keyof CombinationDecisionDto)[] = [
                    'title', 'highlights', 'specifications', 'overview',
                    'whatInBox', 'freeItems', 'price', 'package',
                ];
                for (const f of comboFields) {
                    const d = combo[f] as FieldDecisionDto | undefined;
                    if (d) decisions.push(d);
                }
            }
        }

        return decisions;
    }

    /**
     * Builds a flat map of { [reasonId]: { id, code, label, section, fieldName } }
     * from ALL rejection reason IDs referenced anywhere in fieldDecisions.
     * Used by the frontend to render "View Reason" detail modals.
     */
    private async buildRejectionReasonsMap(fieldDecisions: any, topLevelIds: string[] = []): Promise<Record<string, any>> {
        if (!fieldDecisions && topLevelIds.length === 0) return {};

        const allIds = new Set<string>();
        topLevelIds.forEach((id) => allIds.add(id));

        if (!fieldDecisions) {
            // Only top-level ids (violation case)
            if (allIds.size === 0) return {};
            const reasons = await this.prisma.productRejectionReason.findMany({
                where: { id: { in: [...allIds] } },
                select: { id: true, section: true, fieldName: true, code: true, label: true },
            });
            return Object.fromEntries(reasons.map((r) => [r.id, r]));
        }

        const collectIds = (d: any) => {
            if (d?.rejectionReasonIds?.length) {
                (d.rejectionReasonIds as string[]).forEach((id) => allIds.add(id));
            }
        };

        // Flat fields
        const flatFields = [
            'title', 'brand', 'condition', 'category',
            'images', 'video', 'highlights', 'specifications', 'overview',
            'whatInBox', 'freeItems', 'warranty', 'sizeGuide',
            'price', 'priceTier', 'package',
        ];
        flatFields.forEach((f) => collectIds(fieldDecisions[f]));

        // Per variant level
        if (fieldDecisions.variantLevelDecisions) {
            Object.values(fieldDecisions.variantLevelDecisions).forEach(collectIds);
        }

        // Per option media
        if (fieldDecisions.variantOptionMediaDecisions) {
            for (const opt of Object.values(fieldDecisions.variantOptionMediaDecisions) as any[]) {
                collectIds(opt?.images);
                collectIds(opt?.video);
            }
        }

        // Per combination
        if (fieldDecisions.variantCombinationDecisions) {
            for (const combo of Object.values(fieldDecisions.variantCombinationDecisions) as any[]) {
                ['title', 'highlights', 'specifications', 'overview', 'whatInBox', 'freeItems', 'price', 'package']
                    .forEach((f) => collectIds(combo?.[f]));
            }
        }

        if (allIds.size === 0) return {};

        const reasons = await this.prisma.productRejectionReason.findMany({
            where: { id: { in: [...allIds] } },
            select: { id: true, section: true, fieldName: true, code: true, label: true },
        });

        return Object.fromEntries(reasons.map((r) => [r.id, r]));
    }

    // ─── Version Logging ─────────────────────────────────────────────────────

    private async logProductVersion(
        productId: string,
        changeType: ProductChangeType,
        changedBy: string,
        changedByType: ChangedByType,
        changeDescription: string,
        dataSnapshot: Record<string, any>,
        adminNotes?: string,
    ) {
        return this.logProductVersionTx(
            this.prisma,
            productId,
            changeType,
            changedBy,
            changedByType,
            changeDescription,
            dataSnapshot,
            adminNotes,
        );
    }

    private async logProductVersionTx(
        tx: any,
        productId: string,
        changeType: ProductChangeType,
        changedBy: string,
        changedByType: ChangedByType,
        changeDescription: string,
        dataSnapshot: Record<string, any>,
        adminNotes?: string,
    ) {
        const last = await tx.productVersion.findFirst({
            where: { productId },
            orderBy: { versionNumber: 'desc' },
            select: { versionNumber: true },
        });

        const versionNumber = (last?.versionNumber ?? 0) + 1;
        const versionId = `PRD-VER-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

        return tx.productVersion.create({
            data: {
                versionId,
                productId,
                versionNumber,
                changeType,
                changeDescription,
                dataSnapshot,
                changedBy,
                changedByType,
                adminId: changedByType === ChangedByType.ADMIN ? changedBy : null,
                adminNotes: adminNotes ?? null,
            },
        });
    }

    // ─── Post-approval status resolution ─────────────────────────────────────

    /**
     * Determines the product's actual landing status after an admin approval.
     *
     * An admin's decision is always APPROVED or REJECTED, but a product the admin
     * approves should land at INACTIVE when:
     *   - SINGLE:    seller submitted with product-level availability = false
     *   - VARIABLE:  every variant was submitted with isEnabled = false
     *
     * In both cases the admin has approved the content — the product is just
     * initially inactive because the seller pre-set its availability that way.
     * approvedAt / publishedAt are still stamped; only the status differs.
     *
     * For REJECTED and all other product types the adminDecision is returned as-is.
     */
    private resolvePostApprovalStatus(
        adminDecision: ProductStatus,
        product: any,
    ): ProductStatus {
        if (adminDecision !== ProductStatus.APPROVED) return adminDecision;

        if (product.productType === ProductType.SINGLE) {
            if (product.availability === false) return ProductStatus.INACTIVE;
        }

        if (product.productType === ProductType.VARIABLE) {
            const variants: Array<{ isEnabled: boolean }> =
                product.variableProduct?.variants ?? [];
            if (variants.length > 0 && variants.every((v) => !v.isEnabled)) {
                return ProductStatus.INACTIVE;
            }
        }

        return ProductStatus.APPROVED;
    }

    // ─── Claim Expiry Cleanup ────────────────────────────────────────────────

    private async releaseExpiredClaims() {
        try {
            const expiry = new Date(Date.now() - CLAIM_TIMEOUT_HOURS * 3600 * 1000);
            await this.prisma.product.updateMany({
                where: {
                    status: ProductStatus.UNDER_REVIEW,
                    claimedAt: { lt: expiry },
                },
                data: {
                    status: ProductStatus.PENDING,
                    claimedBy: null,
                    claimedAt: null,
                },
            });
        } catch (e) {
            this.logger.warn('Failed to release expired product claims', e);
        }
    }
}
