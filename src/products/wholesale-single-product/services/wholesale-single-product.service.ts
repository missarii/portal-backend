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
import { ProductIdGeneratorService } from '../../single-product/services/product-id-generator.service';
import { MediaCenterService } from '../../../media-center/services/media-center.service';
import { CART_VALIDATION_QUEUE } from '../../../cart/processors/cart-validation.processor';
import {
    CreateWholesaleSingleProductDto,
    CreateWholesaleSingleProductDraftDto,
    UpdateWholesaleSingleProductDto,
    WholesaleSingleProductQueryDto,
    WholesaleSingleProductResponseDto,
    WholesaleProductListItemResponseDto,
    PaginatedWholesaleProductResponseDto,
    WholesaleProductImageResponseDto,
    WholesaleSpecificationResponseDto,
    WholesaleBoxItemResponseDto,
} from '../dto';
import { PriceTierInputDto } from '../dto/price-tier.dto';
import { ProductStatus, ProductType, WarrantyType, WholesaleDiscountType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Wholesale Single Product Service
 *
 * Product Lifecycle (same as Single Product):
 * 1. createProduct - Seller creates product (DRAFT status)
 * 2. submitProduct - Seller submits for review (PENDING status)
 * 3. Admin reviews - Approves (APPROVED) or Rejects (REJECTED)
 * 4. updateProduct - Seller can update (depends on status)
 *
 * Key difference from Single Product:
 * - Pricing is tier-based (not a single price)
 * - 6 discount types with different tier field structures
 * - MOQ is auto-derived from first tier
 */
@Injectable()
export class WholesaleSingleProductService {
    private readonly logger = new Logger(WholesaleSingleProductService.name);

    constructor(
        private prisma: PrismaService,
        private productIdGenerator: ProductIdGeneratorService,
        private mediaCenterService: MediaCenterService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    /**
     * Create a new wholesale single product (Save as Draft OR Publish for Review)
     */
    async createProduct(
        sellerId: string,
        dto: CreateWholesaleSingleProductDto | CreateWholesaleSingleProductDraftDto,
        isDraft: boolean = true,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
        sizeGuideImageFile?: Express.Multer.File,
    ): Promise<WholesaleSingleProductResponseDto> {
        this.logger.log(`Creating wholesale single product for seller: ${sellerId}`);

        const seller = await this.validateSeller(sellerId);

        await this.validateCategory(dto.categoryLevel3Id);

        // Brand handling
        let brandId: string | null = null;
        let isBrandPending = false;
        let pendingBrandName: string | null = null;

        if (dto.brandId) {
            await this.validateBrand(dto.brandId);
            brandId = dto.brandId;
        } else if (dto.pendingBrandName) {
            isBrandPending = true;
            pendingBrandName = dto.pendingBrandName;
        } else if (!isDraft) {
            throw new BadRequestException('Either brandId or pendingBrandName must be provided');
        }

        // Image handling: direct upload + media center IDs
        let imageIds: string[] = [];

        if (imageFiles && imageFiles.length > 0) {
            const uploadResults = await this.mediaCenterService.uploadFiles(
                sellerId,
                imageFiles,
                { isPublic: true, tags: ['product-image'] },
            );

            if (uploadResults.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload ${uploadResults.failed.length} image(s)`,
                );
            }

            imageIds.push(...uploadResults.successful.map((r: any) => r.file.id));
        }

        if (dto.imageIds && dto.imageIds.length > 0) {
            await this.validateMediaFiles(sellerId, dto.imageIds);
            imageIds.push(...dto.imageIds);
        }

        if (imageIds.length === 0 && !isDraft) {
            throw new BadRequestException('At least one product image is required');
        }

        if (imageIds.length > 8) {
            throw new BadRequestException(`Maximum 8 images allowed. You provided ${imageIds.length}.`);
        }

        // Video handling
        let videoFileId: string | null = null;
        if (videoFile) {
            const result = await this.mediaCenterService.uploadFiles(
                sellerId,
                [videoFile],
                { isPublic: true, tags: ['product-video'] },
            );
            if (result.failed.length > 0) {
                throw new BadRequestException(`Failed to upload video: ${result.failed[0].error}`);
            }
            videoFileId = result.successful[0].file.id;
        } else if (dto.videoId) {
            await this.validateVideoFile(sellerId, dto.videoId);
            videoFileId = dto.videoId;
        }

        // Size guide handling
        let sizeGuideImageId: string | null = null;
        if (sizeGuideImageFile) {
            const result = await this.mediaCenterService.uploadFiles(
                sellerId,
                [sizeGuideImageFile],
                { isPublic: true, tags: ['size-guide'] },
            );
            if (result.failed.length > 0) {
                throw new BadRequestException(`Failed to upload size guide image`);
            }
            sizeGuideImageId = result.successful[0].file.id;
        }

        if (dto.importCountryId) {
            await this.validateCountry(dto.importCountryId);
        }

        // Price tier validation + computation (only when tiers are provided)
        let computedTiers: any[] = [];
        let minimumOrderQuantity = 1;

        if (!isDraft) {
            // Publish: tiers required
            const publishDto = dto as CreateWholesaleSingleProductDto;
            this.validatePriceTiers(publishDto.discountType, publishDto.priceTiers);
            computedTiers = this.computePriceTiers(publishDto.discountType, publishDto.priceTiers);
            minimumOrderQuantity = this.deriveMOQ(publishDto.discountType, computedTiers);

            const stockForPublish = publishDto.stock ?? 0;
            if (stockForPublish < minimumOrderQuantity) {
                throw new BadRequestException('Stock cannot be less than the minimum order quantity');
            }
        } else if ((dto as CreateWholesaleSingleProductDraftDto).priceTiers?.length) {
            // Draft: validate tiers if provided
            const draftDto = dto as CreateWholesaleSingleProductDraftDto;
            if (draftDto.discountType) {
                this.validatePriceTiers(draftDto.discountType, draftDto.priceTiers!);
                computedTiers = this.computePriceTiers(draftDto.discountType, draftDto.priceTiers!);
                minimumOrderQuantity = this.deriveMOQ(draftDto.discountType, computedTiers);
            }
        }

        // Product ID + slug
        const productId = isDraft ? null : await this.productIdGenerator.generateProductId();
        const slug = this.productIdGenerator.generateSlug(dto.title, productId);
        const titleLower = dto.title.toLowerCase();

        // Package dimensions
        const volumetricWeight =
            dto.packageLength && dto.packageWidth && dto.packageHeight
                ? (dto.packageLength * dto.packageWidth * dto.packageHeight) / 5000
                : null;

        const productStatus = isDraft ? ProductStatus.DRAFT : ProductStatus.PENDING;
        const submittedAt = !isDraft ? new Date() : null;

        const result = await this.prisma.$transaction(async (tx) => {
            const product = await tx.product.create({
                data: {
                    productId,
                    productType: ProductType.WHOLESALE_SINGLE,
                    title: dto.title,
                    titleLower,
                    slug,
                    categoryLevel3Id: dto.categoryLevel3Id,
                    brandId,
                    brandName: isBrandPending ? pendingBrandName : null,
                    isBrandPending,
                    pendingBrandName,
                    condition: dto.condition || null,
                    videoUrl: dto.videoUrl || null,
                    videoType: dto.videoType || null,
                    videoFileId,
                    highlights: dto.highlights || [],
                    specifications: (dto.specifications as any) || null,
                    overview: dto.overview || '',
                    whatInBox: (dto.whatInBox as any) || null,
                    freeItems: (dto.freeItems as any) || null,
                    hasSizeGuide: dto.hasSizeGuide || false,
                    sizeGuideImageId,
                    isImported: dto.isImported || false,
                    importCountryId: dto.importCountryId || null,
                    estimatedShippingDays: dto.estimatedShippingDays || null,
                    warrantyType: dto.warrantyType || null,
                    warrantyPeriod: dto.warrantyPeriod || null,
                    warrantyUnit: dto.warrantyUnit || null,
                    warrantyPolicy: dto.warrantyPolicy || null,
                    status: productStatus,
                    availability: dto.availability !== false,
                    sellerId,
                    storeId: seller.store!.storeId,
                    submittedAt,
                    rejectionReasons: [],
                    searchKeywords: [],
                },
            });

            const publishDto = dto as CreateWholesaleSingleProductDto;
            const wholesaleProduct = await tx.wholesaleSingleProduct.create({
                data: {
                    productId: product.id,
                    discountType: publishDto.discountType || WholesaleDiscountType.FIXED_PRICE,
                    priceTiers: computedTiers as any,
                    minimumOrderQuantity,
                    stock: dto.stock || 0,
                    lowStockThreshold: 5,
                    hasSellerSku: dto.hasSellerSku || false,
                    sellerSku: dto.sellerSku || null,
                    packageWeight: new Decimal(dto.packageWeight || 0),
                    packageLength: new Decimal(dto.packageLength || 0),
                    packageWidth: new Decimal(dto.packageWidth || 0),
                    packageHeight: new Decimal(dto.packageHeight || 0),
                    volumetricWeight: volumetricWeight
                        ? new Decimal(volumetricWeight.toFixed(3))
                        : null,
                },
            });

            const productImages = await Promise.all(
                imageIds.map((mediaFileId, index) =>
                    tx.productImage.create({
                        data: {
                            productId: product.id,
                            mediaFileId,
                            sortOrder: index,
                            isPrimary: index === 0,
                        },
                    }),
                ),
            );

            if (imageIds.length > 0) {
                await tx.mediaFile.updateMany({
                    where: { id: { in: imageIds } },
                    data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                });
            }

            if (videoFileId) {
                await tx.mediaFile.update({
                    where: { id: videoFileId },
                    data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                });
            }

            if (sizeGuideImageId) {
                await tx.mediaFile.update({
                    where: { id: sizeGuideImageId },
                    data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                });
            }

            return { product, wholesaleProduct, productImages };
        });

        this.logger.log(`Wholesale single product created: ${result.product.productId}`);

        return this.getProductById(result.product.id, sellerId);
    }

    /**
     * Update a wholesale single product
     */
    async updateProduct(
        productId: string,
        sellerId: string,
        dto: UpdateWholesaleSingleProductDto,
        isDraft: boolean = false,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
    ): Promise<WholesaleSingleProductResponseDto> {
        this.logger.log(`Updating wholesale single product: ${productId}`);

        // Upload any directly-submitted files and merge IDs into the DTO
        if (imageFiles && imageFiles.length > 0) {
            const uploadResults = await this.mediaCenterService.uploadFiles(sellerId, imageFiles, {
                isPublic: true,
                tags: ['product-image'],
            });
            if (uploadResults.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload image(s): ${uploadResults.failed.map((f: any) => f.error).join(', ')}`,
                );
            }
            const uploadedIds = uploadResults.successful.map((r: any) => r.file.id);
            (dto as any).imageIds = [...((dto as any).imageIds || []), ...uploadedIds];
        }

        let videoWasDirectlyUploaded = false;
        if (videoFile) {
            const videoUploadResult = await this.mediaCenterService.uploadFiles(sellerId, [videoFile], {
                isPublic: true,
                tags: ['product-video'],
            });
            if (videoUploadResult.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload video: ${videoUploadResult.failed[0].error}`,
                );
            }
            (dto as any).videoId = videoUploadResult.successful[0].file.id;
            videoWasDirectlyUploaded = true;
        }

        const existingProduct = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            include: { wholesaleSingleProduct: true, images: true },
        });

        if (!existingProduct) throw new NotFoundException('Product not found');
        if (existingProduct.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to update this product');
        }
        if (existingProduct.status === ProductStatus.UNDER_REVIEW) {
            throw new BadRequestException('Product is under review and cannot be edited');
        }
        if (existingProduct.status === ProductStatus.PENDING) {
            throw new BadRequestException('Product is already submitted for review and cannot be edited');
        }
        if (existingProduct.status === ProductStatus.DELETED) {
            throw new BadRequestException('Deleted product cannot be edited');
        }

        // keepAsDraft only applies when the product is currently a DRAFT
        const keepAsDraft = isDraft && existingProduct.status === ProductStatus.DRAFT;

        // When publishing a draft for the first time, assign a productId
        let newProductId = existingProduct.productId;
        if (!keepAsDraft && existingProduct.status === ProductStatus.DRAFT && !existingProduct.productId) {
            newProductId = await this.productIdGenerator.generateProductId();
        }

        const reviewResetFields = keepAsDraft
            ? { status: ProductStatus.DRAFT }
            : {
                status: ProductStatus.PENDING,
                submittedAt: new Date(),
                ...(newProductId !== existingProduct.productId && { productId: newProductId }),
                fieldDecisions: null,
                reviewedBy: null,
                reviewedAt: null,
                reviewNotes: null,
                rejectionReasons: [],
                rejectionCustomReason: null,
                claimedBy: null,
                claimedAt: null,
            };

        if (dto.categoryLevel3Id) await this.validateCategory(dto.categoryLevel3Id);
        if (dto.brandId) await this.validateBrand(dto.brandId);
        if (dto.imageIds) await this.validateMediaFiles(sellerId, dto.imageIds);
        if (dto.importCountryId) await this.validateCountry(dto.importCountryId);

        // Price tier validation and computation
        let computedTiers: any[] | undefined;
        let minimumOrderQuantity: number | undefined;

        if (dto.priceTiers && dto.priceTiers.length > 0) {
            const discountType = dto.discountType || existingProduct.wholesaleSingleProduct!.discountType;
            this.validatePriceTiers(discountType, dto.priceTiers);
            computedTiers = this.computePriceTiers(discountType, dto.priceTiers);
            minimumOrderQuantity = this.deriveMOQ(discountType, computedTiers);
        }

        // Stock vs MOQ check is only enforced when submitting for review
        if (!keepAsDraft && (computedTiers !== undefined || dto.stock !== undefined)) {
            const effectiveMOQ = minimumOrderQuantity ?? existingProduct.wholesaleSingleProduct!.minimumOrderQuantity;
            const effectiveStock = dto.stock ?? existingProduct.wholesaleSingleProduct!.stock;
            if (effectiveStock < effectiveMOQ) {
                throw new BadRequestException('Stock cannot be less than the minimum order quantity');
            }
        }

        // Recompute slug when title changes or a productId is assigned for the first time
        const titleForSlug = dto.title || existingProduct.title;
        const shouldUpdateSlug =
            (dto.title !== undefined && dto.title !== existingProduct.title) ||
            newProductId !== existingProduct.productId;
        const slug = shouldUpdateSlug
            ? this.productIdGenerator.generateSlug(titleForSlug, newProductId)
            : existingProduct.slug;

        const titleLower = dto.title ? dto.title.toLowerCase() : existingProduct.titleLower;

        // Compute which images are genuinely removed or added so we can clean up R2 after the tx
        const oldImageIds = existingProduct.images.map((img) => img.mediaFileId);
        let removedImageIds: string[] = [];
        let addedImageIds: string[] = [];
        if (dto.imageIds) {
            const newSet = new Set(dto.imageIds);
            const oldSet = new Set(oldImageIds);
            removedImageIds = oldImageIds.filter((id) => !newSet.has(id));
            addedImageIds = dto.imageIds.filter((id) => !oldSet.has(id));
        }

        let volumetricWeight = existingProduct.wholesaleSingleProduct!.volumetricWeight;
        if (dto.packageLength || dto.packageWidth || dto.packageHeight) {
            const l = dto.packageLength || Number(existingProduct.wholesaleSingleProduct!.packageLength);
            const w = dto.packageWidth || Number(existingProduct.wholesaleSingleProduct!.packageWidth);
            const h = dto.packageHeight || Number(existingProduct.wholesaleSingleProduct!.packageHeight);
            volumetricWeight = new Decimal(((l * w * h) / 5000).toFixed(3));
        }

        // Compute new video state — if nothing is provided the existing video is removed.
        // (dto as any).videoId is already set above when a video file was directly uploaded.
        const oldVideoFileId = existingProduct.videoFileId;
        let newVideoFileId: string | null = null;
        let newVideoType: string | null = null;
        let newVideoUrl: string | null = null;

        const incomingVideoId = (dto as any).videoId;
        if (incomingVideoId) {
            if (!videoWasDirectlyUploaded) {
                await this.validateVideoFile(sellerId, incomingVideoId);
            }
            newVideoFileId = incomingVideoId;
            newVideoType = 'UPLOAD';
        } else if (dto.videoUrl) {
            newVideoUrl = dto.videoUrl;
            newVideoType = dto.videoType || 'YOUTUBE';
        }
        // else: nothing provided → all null (removes existing video)

        const videoFileChanged = newVideoFileId !== oldVideoFileId;

        await this.prisma.$transaction(async (tx) => {
            await tx.product.update({
                where: { id: existingProduct.id },
                data: {
                    ...(dto.title && { title: dto.title, titleLower }),
                    ...(shouldUpdateSlug && { slug }),
                    ...(dto.brandId && { brandId: dto.brandId, isBrandPending: false }),
                    ...(dto.pendingBrandName && {
                        brandName: dto.pendingBrandName,
                        isBrandPending: true,
                        pendingBrandName: dto.pendingBrandName,
                    }),
                    ...(dto.condition && { condition: dto.condition }),
                    videoUrl: newVideoUrl,
                    videoType: newVideoType as any,
                    ...(videoFileChanged && { videoFileId: newVideoFileId }),
                    ...(dto.highlights && { highlights: dto.highlights }),
                    ...(dto.specifications && { specifications: dto.specifications as any }),
                    ...(dto.overview && { overview: dto.overview }),
                    ...(dto.whatInBox !== undefined && { whatInBox: dto.whatInBox as any || null }),
                    ...(dto.freeItems !== undefined && { freeItems: dto.freeItems as any || null }),
                    ...(dto.hasSizeGuide !== undefined && { hasSizeGuide: dto.hasSizeGuide }),
                    ...(dto.isImported !== undefined && { isImported: dto.isImported }),
                    ...(dto.importCountryId !== undefined && { importCountryId: dto.importCountryId || null }),
                    ...(dto.estimatedShippingDays !== undefined && { estimatedShippingDays: dto.estimatedShippingDays || null }),
                    ...(dto.warrantyType && { warrantyType: dto.warrantyType }),
                    ...(dto.warrantyPeriod !== undefined && { warrantyPeriod: dto.warrantyPeriod || null }),
                    ...(dto.warrantyUnit !== undefined && { warrantyUnit: dto.warrantyUnit || null }),
                    ...(dto.warrantyPolicy !== undefined && { warrantyPolicy: dto.warrantyPolicy || null }),
                    ...(dto.availability !== undefined && { availability: dto.availability }),
                    ...reviewResetFields,
                    lastEditedAt: new Date(),
                },
            });

            await tx.wholesaleSingleProduct.update({
                where: { productId: existingProduct.id },
                data: {
                    ...(dto.discountType && { discountType: dto.discountType }),
                    ...(computedTiers && { priceTiers: computedTiers as any }),
                    ...(minimumOrderQuantity !== undefined && { minimumOrderQuantity }),
                    ...(dto.stock !== undefined && { stock: dto.stock }),
                    ...(dto.hasSellerSku !== undefined && { hasSellerSku: dto.hasSellerSku }),
                    ...(dto.sellerSku !== undefined && { sellerSku: dto.sellerSku || null }),
                    ...(dto.packageWeight && { packageWeight: new Decimal(dto.packageWeight) }),
                    ...(dto.packageLength && { packageLength: new Decimal(dto.packageLength) }),
                    ...(dto.packageWidth && { packageWidth: new Decimal(dto.packageWidth) }),
                    ...(dto.packageHeight && { packageHeight: new Decimal(dto.packageHeight) }),
                    volumetricWeight,
                },
            });

            // Update images if provided
            if (dto.imageIds) {
                await tx.productImage.deleteMany({ where: { productId: existingProduct.id } });

                if (removedImageIds.length > 0) {
                    await tx.mediaFile.updateMany({
                        where: { id: { in: removedImageIds } },
                        data: { usageCount: { decrement: 1 } },
                    });
                }

                await Promise.all(
                    dto.imageIds.map((mediaFileId, index) =>
                        tx.productImage.create({
                            data: {
                                productId: existingProduct.id,
                                mediaFileId,
                                sortOrder: index,
                                isPrimary: index === 0,
                            },
                        }),
                    ),
                );

                if (addedImageIds.length > 0) {
                    await tx.mediaFile.updateMany({
                        where: { id: { in: addedImageIds } },
                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                    });
                }
            }

            // Track video file usage changes
            if (videoFileChanged) {
                if (oldVideoFileId) {
                    await tx.mediaFile.update({
                        where: { id: oldVideoFileId },
                        data: { usageCount: { decrement: 1 } },
                    });
                }
                if (newVideoFileId) {
                    await tx.mediaFile.update({
                        where: { id: newVideoFileId },
                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                    });
                }
            }
        });

        this.logger.log(`Wholesale single product updated: ${productId}`);

        // Delete removed images from R2 + DB (only those with usageCount now 0)
        if (removedImageIds.length > 0) {
            await this.mediaCenterService.deleteUnusedMediaFiles(removedImageIds);
        }

        // Delete replaced/removed video from R2 + DB if no longer used anywhere
        if (videoFileChanged && oldVideoFileId) {
            await this.mediaCenterService.deleteUnusedMediaFiles([oldVideoFileId]);
        }

        if (existingProduct.status === ProductStatus.APPROVED) {
            await this.cartValidationQueue.add('product-unavailable', { productId: existingProduct.id });
        }

        return this.getProductById(existingProduct.id, sellerId);
    }

    /**
     * Get a product by its public productId (WHOLESALE-LK-XXXXXXX)
     */
    async getProduct(
        productId: string,
        sellerId?: string,
    ): Promise<WholesaleSingleProductResponseDto> {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
        });
        if (!product) throw new NotFoundException('Product not found');
        return this.getProductById(product.id, sellerId);
    }

    /**
     * List wholesale single products for a seller with filters
     */
    async listProducts(
        sellerId: string,
        query: WholesaleSingleProductQueryDto,
    ): Promise<PaginatedWholesaleProductResponseDto> {
        const {
            status,
            search,
            categoryId,
            brandId,
            discountType,
            availability,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'desc',
            startDate,
            endDate,
        } = query;

        const where: any = {
            sellerId,
            productType: ProductType.WHOLESALE_SINGLE,
        };

        if (status) where.status = status;
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { titleLower: { contains: search.toLowerCase() } },
            ];
        }
        if (categoryId) where.categoryLevel3Id = categoryId;
        if (brandId) where.brandId = brandId;
        if (availability !== undefined) where.availability = availability;
        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) where.createdAt.gte = new Date(startDate);
            if (endDate) where.createdAt.lte = new Date(endDate);
        }

        const wholesaleWhere: any = {};
        if (discountType) wholesaleWhere.discountType = discountType;

        const total = await this.prisma.product.count({ where });

        const products = await this.prisma.product.findMany({
            where,
            include: {
                wholesaleSingleProduct: true,
                images: {
                    where: { isPrimary: true },
                    include: { mediaFile: true },
                },
                categoryLevel3: true,
                brand: true,
            },
            orderBy: { [sortBy]: sortOrder },
            skip: (page - 1) * limit,
            take: limit,
        });

        // Filter by discountType in memory (since it's on the related table)
        const filtered = discountType
            ? products.filter((p) => p.wholesaleSingleProduct?.discountType === discountType)
            : products;

        const data = await Promise.all(filtered.map((p) => this.mapToListItemResponse(p)));

        return new PaginatedWholesaleProductResponseDto(data, total, page, limit);
    }

    // ============================================
    // PRICE TIER VALIDATION & COMPUTATION
    // ============================================

    /**
     * Validate price tiers based on discount type.
     * Throws BadRequestException with a descriptive message on failure.
     */
    private validatePriceTiers(
        discountType: WholesaleDiscountType,
        tiers: PriceTierInputDto[],
    ): void {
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

        // Validate units per carton consistency for carton types
        if (isCartonBased) {
            const unitsPerCarton = tiers[0].unitsPerCarton;
            if (!unitsPerCarton || unitsPerCarton < 1) {
                throw new BadRequestException('Tier 1: unitsPerCarton is required');
            }
            for (let i = 1; i < tiers.length; i++) {
                if (tiers[i].unitsPerCarton !== unitsPerCarton) {
                    throw new BadRequestException(
                        `Units per carton must remain the same across all tiers`,
                    );
                }
            }
        }

        for (let i = 0; i < tiers.length; i++) {
            const tier = tiers[i];
            const tierLabel = `Tier ${i + 1}`;
            const prev = i > 0 ? tiers[i - 1] : null;

            if (isQuantityBased) {
                if (!tier.minQuantity || tier.minQuantity < 1) {
                    throw new BadRequestException(`${tierLabel}: minQuantity is required and must be >= 1`);
                }
                if (!tier.unitPrice || tier.unitPrice <= 0) {
                    throw new BadRequestException(`${tierLabel}: unitPrice is required and must be > 0`);
                }
                if (prev) {
                    if (tier.minQuantity <= prev.minQuantity!) {
                        throw new BadRequestException(
                            `The minimum quantity for each tier must be higher than the previous tier`,
                        );
                    }
                }
            }

            if (isCartonBased) {
                if (!tier.minCartons || tier.minCartons < 1) {
                    throw new BadRequestException(`${tierLabel}: minCartons is required and must be >= 1`);
                }
                if (!tier.cartonPrice || tier.cartonPrice <= 0) {
                    throw new BadRequestException(`${tierLabel}: cartonPrice is required and must be > 0`);
                }
                if (!tier.unitsPerCarton || tier.unitsPerCarton < 1) {
                    throw new BadRequestException(`${tierLabel}: unitsPerCarton is required and must be >= 1`);
                }
                if (prev) {
                    if (tier.minCartons <= prev.minCartons!) {
                        throw new BadRequestException(
                            `The minimum cartons for each tier must be higher than the previous tier`,
                        );
                    }
                }
            }

            switch (discountType) {
                case WholesaleDiscountType.FIXED_PRICE:
                    if (prev) {
                        if (tier.unitPrice! >= prev.unitPrice!) {
                            throw new BadRequestException(
                                `The unit price for each tier must be lower than the previous tier`,
                            );
                        }
                    }
                    break;

                case WholesaleDiscountType.DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0) {
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    }
                    if (tier.discountAmount >= tier.unitPrice!) {
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than unitPrice`);
                    }
                    {
                        const effectivePct = Math.round((tier.discountAmount / tier.unitPrice!) * 100);
                        if (effectivePct < 5 || effectivePct > 80) {
                            throw new BadRequestException(
                                effectivePct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                            );
                        }
                    }
                    if (prev) {
                        if (tier.discountAmount <= prev.discountAmount!) {
                            throw new BadRequestException(
                                `The discount amount for each tier must be higher than the previous tier`,
                            );
                        }
                    }
                    break;

                case WholesaleDiscountType.DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage < 5) {
                        throw new BadRequestException('Offer price must be at least 5% lower');
                    }
                    if (tier.discountPercentage > 80) {
                        throw new BadRequestException('Offer price cannot be over 80%');
                    }
                    if (prev) {
                        if (tier.discountPercentage <= prev.discountPercentage!) {
                            throw new BadRequestException(
                                `The discount percentage for each tier must be higher than the previous tier`,
                            );
                        }
                    }
                    break;

                case WholesaleDiscountType.CARTON_FIXED_PRICE:
                    if (prev) {
                        if (tier.cartonPrice! >= prev.cartonPrice!) {
                            throw new BadRequestException(
                                `The carton price for each tier must be lower than the previous tier`,
                            );
                        }
                    }
                    break;

                case WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0) {
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    }
                    if (tier.discountAmount >= tier.cartonPrice!) {
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than cartonPrice`);
                    }
                    {
                        const effectivePct = Math.round((tier.discountAmount / tier.cartonPrice!) * 100);
                        if (effectivePct < 5 || effectivePct > 80) {
                            throw new BadRequestException(
                                effectivePct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                            );
                        }
                    }
                    if (prev) {
                        if (tier.discountAmount <= prev.discountAmount!) {
                            throw new BadRequestException(
                                `The discount amount for each tier must be higher than the previous tier`,
                            );
                        }
                    }
                    break;

                case WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage < 5) {
                        throw new BadRequestException('Offer price must be at least 5% lower');
                    }
                    if (tier.discountPercentage > 80) {
                        throw new BadRequestException('Offer price cannot be over 80%');
                    }
                    if (prev) {
                        if (tier.discountPercentage <= prev.discountPercentage!) {
                            throw new BadRequestException(
                                `The discount percentage for each tier must be higher than the previous tier`,
                            );
                        }
                    }
                    break;
            }
        }
    }

    /**
     * Compute and return tiers with all calculated fields populated.
     * Stored in DB as the final source of truth.
     */
    private computePriceTiers(
        discountType: WholesaleDiscountType,
        tiers: PriceTierInputDto[],
    ): any[] {
        return tiers.map((tier) => {
            switch (discountType) {
                case WholesaleDiscountType.FIXED_PRICE:
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                    };

                case WholesaleDiscountType.DISCOUNT_AMOUNT: {
                    const finalUnitPrice = parseFloat(
                        (tier.unitPrice! - tier.discountAmount!).toFixed(2),
                    );
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                        discountAmount: parseFloat(tier.discountAmount!.toFixed(2)),
                        finalUnitPrice,
                    };
                }

                case WholesaleDiscountType.DISCOUNT_PERCENTAGE: {
                    const finalUnitPrice = parseFloat(
                        (tier.unitPrice! * (1 - tier.discountPercentage! / 100)).toFixed(2),
                    );
                    return {
                        minQuantity: tier.minQuantity,
                        unitPrice: parseFloat(tier.unitPrice!.toFixed(2)),
                        discountPercentage: parseFloat(tier.discountPercentage!.toFixed(2)),
                        finalUnitPrice,
                    };
                }

                case WholesaleDiscountType.CARTON_FIXED_PRICE: {
                    const unitPrice = parseFloat(
                        (tier.cartonPrice! / tier.unitsPerCarton!).toFixed(2),
                    );
                    return {
                        minCartons: tier.minCartons,
                        cartonPrice: parseFloat(tier.cartonPrice!.toFixed(2)),
                        unitsPerCarton: tier.unitsPerCarton,
                        unitPrice,
                    };
                }

                case WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT: {
                    const finalCartonPrice = parseFloat(
                        (tier.cartonPrice! - tier.discountAmount!).toFixed(2),
                    );
                    const unitPrice = parseFloat(
                        (finalCartonPrice / tier.unitsPerCarton!).toFixed(2),
                    );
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
                    const finalCartonPrice = parseFloat(
                        (tier.cartonPrice! * (1 - tier.discountPercentage! / 100)).toFixed(2),
                    );
                    const unitPrice = parseFloat(
                        (finalCartonPrice / tier.unitsPerCarton!).toFixed(2),
                    );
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

    /**
     * Derive Minimum Order Quantity from the first tier.
     * Quantity-based: first tier's minQuantity.
     * Carton-based: first tier's minCartons * unitsPerCarton.
     */
    private deriveMOQ(discountType: WholesaleDiscountType, computedTiers: any[]): number {
        if (!computedTiers || computedTiers.length === 0) return 1;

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

    // ============================================
    // PRIVATE HELPERS (same pattern as SingleProductService)
    // ============================================

    private async getProductById(
        id: string,
        sellerId?: string,
    ): Promise<WholesaleSingleProductResponseDto> {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: {
                wholesaleSingleProduct: true,
                images: {
                    include: { mediaFile: true },
                    orderBy: { sortOrder: 'asc' },
                },
                videoFile: true,
                sizeGuideImage: true,
                seller: { include: { store: true } },
                categoryLevel3: true,
                brand: true,
                importCountry: true,
            },
        });

        if (!product) throw new NotFoundException('Product not found');

        if (sellerId && product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to view this product');
        }

        return this.mapToProductResponse(product);
    }

    private async validateSeller(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { store: true },
        });

        if (!seller) throw new NotFoundException('Seller not found');
        if (!seller.isRegistrationComplete) {
            throw new BadRequestException(
                'Please complete seller registration before creating products',
            );
        }
        if (!seller.store) {
            throw new BadRequestException('Store not found. Please contact support.');
        }

        return seller;
    }

    private async validateCategory(categoryId: string) {
        const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
        if (!category) throw new BadRequestException('Category not found');
        if (!category.isActive) throw new BadRequestException('Category is not active');
        if (category.level !== 3) throw new BadRequestException('Category must be a Level 3 (leaf) category');
        return category;
    }

    private async validateBrand(brandId: string) {
        const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
        if (!brand) throw new BadRequestException('Brand not found');
        if (!brand.isActive) throw new BadRequestException('Brand is not active');
        return brand;
    }

    private async validateMediaFiles(sellerId: string, ids: string[]) {
        const files = await this.prisma.mediaFile.findMany({ where: { id: { in: ids } } });

        if (files.length !== ids.length) throw new BadRequestException('Some media files not found');

        for (const file of files) {
            if (file.sellerId !== sellerId) {
                throw new ForbiddenException(`Media file ${file.id} does not belong to you`);
            }
            if (file.fileType !== 'IMAGE') {
                throw new BadRequestException(`Media file ${file.id} is not an image`);
            }
            if (file.processingStatus !== 'COMPLETED') {
                throw new BadRequestException(`Media file ${file.id} is still processing`);
            }
        }

        return files;
    }

    private async validateVideoFile(sellerId: string, videoId: string) {
        const file = await this.prisma.mediaFile.findUnique({ where: { id: videoId } });
        if (!file) throw new BadRequestException('Video file not found');
        if (file.sellerId !== sellerId) throw new ForbiddenException(`Video file does not belong to you`);
        if (file.fileType !== 'VIDEO') throw new BadRequestException(`File is not a video`);
        if (file.processingStatus !== 'COMPLETED') throw new BadRequestException(`Video file is still processing`);
        return file;
    }

    private async validateCountry(countryId: string) {
        const country = await this.prisma.country.findUnique({ where: { id: countryId } });
        if (!country) throw new BadRequestException('Import country not found');
        if (!country.isActive) throw new BadRequestException('Import country is not active');
        return country;
    }

    // ============================================
    // RESPONSE MAPPERS
    // ============================================

    private async mapToProductResponse(product: any): Promise<WholesaleSingleProductResponseDto> {
        const ws = product.wholesaleSingleProduct;

        return new WholesaleSingleProductResponseDto({
            id: product.id,
            productId: product.productId,
            productType: product.productType,
            title: product.title,
            slug: product.slug,
            status: product.status,
            availability: product.availability,
            categoryLevel1Id: product.categoryLevel1Id,
            categoryLevel2Id: product.categoryLevel2Id,
            categoryLevel3Id: product.categoryLevel3Id,
            categoryName: product.categoryLevel3?.name || '',
            brandId: product.brandId,
            brandName: product.brand?.name || product.brandName,
            isBrandPending: product.isBrandPending,
            pendingBrandName: product.pendingBrandName,
            condition: product.condition,
            images: await Promise.all(
                product.images.map(
                    async (img: any) =>
                        new WholesaleProductImageResponseDto({
                            id: img.id,
                            mediaFileId: img.mediaFileId,
                            mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(img.mediaFile)) || '',
                            sortOrder: img.sortOrder,
                            isPrimary: img.isPrimary,
                        }),
                ),
            ),
            videoUrl: product.videoUrl,
            videoType: product.videoType,
            videoFileId: product.videoFileId,
            videoFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(product.videoFile)) || null,
            hasSizeGuide: product.hasSizeGuide,
            sizeGuideImageId: product.sizeGuideImageId,
            sizeGuideImageUrl: (await this.mediaCenterService.resolveMediaFileUrl(product.sizeGuideImage)) || null,
            highlights: product.highlights,
            specifications: product.specifications
                ? (product.specifications as any[]).map(
                      (spec: any) => new WholesaleSpecificationResponseDto({ name: spec.name, value: spec.value }),
                  )
                : [],
            overview: product.overview,
            whatInBox: product.whatInBox
                ? (product.whatInBox as any[]).map(
                      (item: any) => new WholesaleBoxItemResponseDto({ name: item.name, quantity: item.quantity }),
                  )
                : null,
            freeItems: product.freeItems
                ? (product.freeItems as any[]).map(
                      (item: any) => new WholesaleBoxItemResponseDto({ name: item.name, quantity: item.quantity }),
                  )
                : null,
            // Wholesale pricing
            discountType: ws?.discountType,
            priceTiers: (ws?.priceTiers as any[]) || [],
            minimumOrderQuantity: ws?.minimumOrderQuantity || 1,
            // Stock
            stock: ws?.stock || 0,
            lowStockThreshold: ws?.lowStockThreshold || 5,
            // Logistics
            hasSellerSku: ws?.hasSellerSku || false,
            sellerSku: ws?.sellerSku || null,
            packageWeight: ws ? Number(ws.packageWeight) : 0,
            packageLength: ws ? Number(ws.packageLength) : 0,
            packageWidth: ws ? Number(ws.packageWidth) : 0,
            packageHeight: ws ? Number(ws.packageHeight) : 0,
            volumetricWeight: ws?.volumetricWeight ? Number(ws.volumetricWeight) : null,
            // Import
            isImported: product.isImported,
            importCountryId: product.importCountryId,
            importCountryName: product.importCountry?.name || null,
            estimatedShippingDays: product.estimatedShippingDays,
            // Warranty
            warrantyType: product.warrantyType,
            warrantyPeriod: product.warrantyPeriod,
            warrantyUnit: product.warrantyUnit,
            warrantyPolicy: product.warrantyPolicy,
            // Admin review
            reviewedBy: product.reviewedBy,
            reviewedAt: product.reviewedAt,
            reviewNotes: product.reviewNotes,
            rejectionReasons: product.rejectionReasons,
            rejectionCustomReason: product.rejectionCustomReason,
            // Ownership
            sellerId: product.sellerId,
            storeId: product.storeId,
            storeName: product.seller?.store?.storeName || '',
            // Timestamps
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
            submittedAt: product.submittedAt,
            approvedAt: product.approvedAt,
            rejectedAt: product.rejectedAt,
            lastEditedAt: product.lastEditedAt,
        });
    }

    private async mapToListItemResponse(product: any): Promise<WholesaleProductListItemResponseDto> {
        const primaryImage = product.images.find((img: any) => img.isPrimary);
        const ws = product.wholesaleSingleProduct;

        return new WholesaleProductListItemResponseDto({
            id: product.id,
            productId: product.productId,
            title: product.title,
            slug: product.slug,
            status: product.status,
            availability: product.availability,
            primaryImage: primaryImage
                ? { mediaFileId: primaryImage.mediaFileId, mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(primaryImage.mediaFile)) || '' }
                : null,
            categoryName: product.categoryLevel3?.name || '',
            brandName: product.brand?.name || product.brandName,
            discountType: ws?.discountType,
            minimumOrderQuantity: ws?.minimumOrderQuantity || 1,
            stock: ws?.stock || 0,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
        });
    }
}
