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
    CreateWholesaleVariableProductDto,
    CreateWholesaleVariableProductDraftDto,
    UpdateWholesaleVariableProductDto,
    UpdateWholesaleVariantDto,
    BulkUpdateWholesaleVariantsDto,
    WholesaleVariableProductQueryDto,
    WholesaleVariableProductResponseDto,
    WholesaleVariableProductListItemResponseDto,
    PaginatedWholesaleVariableProductResponseDto,
    WholesaleProductVariantResponseDto,
    WholesaleVariantLevelResponseDto,
    WholesaleVariantOptionResponseDto,
    WholesaleVariantOptionImageResponseDto,
    WholesaleBoxItemResponseDto,
    WholesaleVariableSpecificationResponseDto,
    WholesaleBulkEditResultDto,
    WholesaleVariantConfigDto,
} from '../dto';
import { PriceTierInputDto } from '../../wholesale-single-product/dto/price-tier.dto';
import { ProductStatus, ProductType, ProductVariantStatus, WholesaleDiscountType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Wholesale Variable Product Service
 *
 * Key Architectural Design:
 * - Price tiers live at PRODUCT level (one set for ALL variants)
 * - Per-variant: availability, stock, hasSellerSku, sellerSku, packageWeight/dims
 * - "Apply To All Variants" = defaultStock, defaultHasSellerSku, defaultPackageWeight/dims stored on WholesaleVariableProduct
 * - "Customize All Variants" = individual WholesaleProductVariant records
 */
@Injectable()
export class WholesaleVariableProductService {
    private readonly logger = new Logger(WholesaleVariableProductService.name);
    private readonly MAX_VARIANTS = 1000;

    constructor(
        private prisma: PrismaService,
        private productIdGenerator: ProductIdGeneratorService,
        private mediaCenterService: MediaCenterService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    // ============================================
    // CREATE
    // ============================================

    async createProduct(
        sellerId: string,
        dto: CreateWholesaleVariableProductDto | CreateWholesaleVariableProductDraftDto,
        isDraft: boolean = true,
        productImageFiles: Express.Multer.File[] = [],
        videoFile?: Express.Multer.File,
        sizeGuideImageFile?: Express.Multer.File,
        optionImageFiles: Record<string, Express.Multer.File[]> = {},
        optionVideoFiles: Record<string, Express.Multer.File> = {},
    ): Promise<WholesaleVariableProductResponseDto> {
        this.logger.log(`Creating wholesale variable product for seller: ${sellerId}`);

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

        // Price tier validation + computation
        let computedTiers: any[] = [];
        let minimumOrderQuantity = 1;

        if (!isDraft) {
            const publishDto = dto as CreateWholesaleVariableProductDto;
            this.validatePriceTiers(publishDto.discountType, publishDto.priceTiers);
            computedTiers = this.computePriceTiers(publishDto.discountType, publishDto.priceTiers);
            minimumOrderQuantity = this.deriveMOQ(publishDto.discountType, computedTiers);

            const totalVariantStock = (publishDto.variants ?? []).reduce(
                (sum: number, v: any) => sum + (v.stock ?? 0), 0,
            );
            if (totalVariantStock < minimumOrderQuantity) {
                throw new BadRequestException('Stock cannot be less than the minimum order quantity');
            }
        } else if ((dto as CreateWholesaleVariableProductDraftDto).priceTiers?.length) {
            const draftDto = dto as CreateWholesaleVariableProductDraftDto;
            if (draftDto.discountType) {
                this.validatePriceTiers(draftDto.discountType, draftDto.priceTiers!);
                computedTiers = this.computePriceTiers(draftDto.discountType, draftDto.priceTiers!);
                minimumOrderQuantity = this.deriveMOQ(draftDto.discountType, computedTiers);
            }
        }

        // Upload product-level images (when no variant level has hasImages=true)
        const uploadedProductImageIds: string[] = [];
        if (productImageFiles.length > 0) {
            const result = await this.mediaCenterService.uploadFiles(
                sellerId,
                productImageFiles,
                { isPublic: true, tags: ['product-image'] },
            );
            if (result.failed.length > 0) {
                throw new BadRequestException(`Failed to upload product image: ${result.failed[0].error}`);
            }
            uploadedProductImageIds.push(...result.successful.map((r: any) => r.file.id));
        }

        const dtoImageIds: string[] = (dto as any).imageIds || [];
        const allProductImageIds = [...uploadedProductImageIds, ...dtoImageIds];

        if (allProductImageIds.length > 0) {
            await this.validateMediaFiles(sellerId, dtoImageIds.filter(id => !uploadedProductImageIds.includes(id)));
        }

        if (allProductImageIds.length > 8) {
            throw new BadRequestException(`Too many product images (${allProductImageIds.length}). Maximum 8 allowed.`);
        }

        // Upload video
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
        } else if ((dto as any).videoId) {
            await this.validateVideoFile(sellerId, (dto as any).videoId);
            videoFileId = (dto as any).videoId;
        }

        // Upload size guide image
        let sizeGuideImageId: string | null = null;
        if (sizeGuideImageFile) {
            const result = await this.mediaCenterService.uploadFiles(
                sellerId,
                [sizeGuideImageFile],
                { isPublic: true, tags: ['size-guide'] },
            );
            if (result.failed.length > 0) {
                throw new BadRequestException(`Failed to upload size guide image: ${result.failed[0].error}`);
            }
            sizeGuideImageId = result.successful[0].file.id;
        }

        // Upload option images before transaction
        const uploadedOptionImageIds: Record<string, string[]> = {};
        for (const [key, imgFiles] of Object.entries(optionImageFiles)) {
            if (imgFiles.length > 0) {
                const result = await this.mediaCenterService.uploadFiles(
                    sellerId,
                    imgFiles,
                    { isPublic: true, tags: ['variant-option-image'] },
                );
                if (result.failed.length > 0) {
                    throw new BadRequestException(`Failed to upload option image: ${result.failed[0].error}`);
                }
                uploadedOptionImageIds[key] = result.successful.map((r: any) => r.file.id);
            }
        }

        // Upload option videos before transaction
        const uploadedOptionVideoIds: Record<string, string> = {};
        for (const [key, vidFile] of Object.entries(optionVideoFiles)) {
            const result = await this.mediaCenterService.uploadFiles(
                sellerId,
                [vidFile],
                { isPublic: true, tags: ['variant-option-video'] },
            );
            if (result.successful.length > 0) {
                uploadedOptionVideoIds[key] = result.successful[0].file.id;
            } else {
                throw new BadRequestException(`Failed to upload option video: ${result.failed[0]?.error}`);
            }
        }

        // Validate import country
        if (dto.importCountryId) {
            await this.validateCountry(dto.importCountryId);
        }

        // Generate product ID + slug
        const productId = isDraft ? null : await this.productIdGenerator.generateProductId();
        const slug = this.productIdGenerator.generateSlug(dto.title, productId);
        const titleLower = dto.title.toLowerCase();

        const productStatus = isDraft ? ProductStatus.DRAFT : ProductStatus.PENDING;
        const submittedAt = !isDraft ? new Date() : null;

        const result = await this.prisma.$transaction(async (tx) => {
            // Create base product
            const product = await tx.product.create({
                data: {
                    productId,
                    productType: ProductType.WHOLESALE_VARIABLE,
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

            // Create product-level images (when no variant level has hasImages=true)
            if (allProductImageIds.length > 0) {
                for (let i = 0; i < allProductImageIds.length; i++) {
                    await tx.productImage.create({
                        data: {
                            productId: product.id,
                            mediaFileId: allProductImageIds[i],
                            sortOrder: i,
                            isPrimary: i === 0,
                        },
                    });
                }
                await tx.mediaFile.updateMany({
                    where: { id: { in: allProductImageIds } },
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

            const publishDto = dto as CreateWholesaleVariableProductDto;

            // Create wholesale variable product record
            const wholesaleVariableProduct = await tx.wholesaleVariableProduct.create({
                data: {
                    productId: product.id,
                    discountType: publishDto.discountType || WholesaleDiscountType.FIXED_PRICE,
                    priceTiers: computedTiers as any,
                    minimumOrderQuantity,
                    defaultStock: dto.defaultStock ?? null,
                    defaultHasSellerSku: dto.defaultHasSellerSku || false,
                    defaultSellerSku: dto.defaultSellerSku || null,
                    defaultPackageWeight: dto.defaultPackageWeight
                        ? new Decimal(dto.defaultPackageWeight)
                        : null,
                    defaultPackageLength: dto.defaultPackageLength
                        ? new Decimal(dto.defaultPackageLength)
                        : null,
                    defaultPackageWidth: dto.defaultPackageWidth
                        ? new Decimal(dto.defaultPackageWidth)
                        : null,
                    defaultPackageHeight: dto.defaultPackageHeight
                        ? new Decimal(dto.defaultPackageHeight)
                        : null,
                },
            });

            // Create variant levels + options + option images
            const variantLevels: any[] = [];
            const optionMap = new Map<string, string>(); // "sortOrder-optionName" -> optionId
            let imageBearingLevelId: string | null = null;

            if (dto.variantLevels && dto.variantLevels.length > 0) {
                for (let levelIndex = 0; levelIndex < dto.variantLevels.length; levelIndex++) {
                    const levelDto = dto.variantLevels[levelIndex];
                    const level = await tx.wholesaleVariantLevel.create({
                        data: {
                            wholesaleVariableProductId: wholesaleVariableProduct.id,
                            name: levelDto.name || '',
                            sortOrder: levelDto.sortOrder || levelIndex + 1,
                            hasImages: levelDto.hasImages || false,
                        },
                    });

                    if (levelDto.hasImages) {
                        imageBearingLevelId = level.id;
                    }

                    const options: any[] = [];
                    if (levelDto.options && levelDto.options.length > 0) {
                        for (let optIndex = 0; optIndex < levelDto.options.length; optIndex++) {
                            const optDto = levelDto.options[optIndex];
                            const mediaKey = `${optIndex}`;

                            // Resolve video (only on image-bearing level)
                            const uploadedVideoId = levelDto.hasImages
                                ? (uploadedOptionVideoIds[mediaKey] || null)
                                : null;
                            const resolvedVideoFileId = uploadedVideoId || optDto.videoFileId || null;
                            const resolvedVideoType = resolvedVideoFileId
                                ? 'UPLOAD'
                                : (optDto.videoType || null);
                            const resolvedVideoUrl =
                                resolvedVideoType === 'YOUTUBE' ? (optDto.videoUrl || null) : null;

                            if (optDto.videoFileId && !uploadedVideoId) {
                                await this.validateVideoFile(sellerId, optDto.videoFileId);
                            }

                            const option = await tx.wholesaleVariantOption.create({
                                data: {
                                    variantLevelId: level.id,
                                    name: optDto.name || '',
                                    sortOrder: optDto.sortOrder ?? optIndex,
                                    videoType: resolvedVideoType as any,
                                    videoUrl: resolvedVideoUrl,
                                    videoFileId: resolvedVideoFileId,
                                },
                            });

                            // Key by sortOrder of the level so variants can look up options
                            optionMap.set(`${levelDto.sortOrder}-${optDto.name}`, option.id);

                            // Create option images (only for image-bearing level)
                            if (levelDto.hasImages) {
                                const uploadedImgIds = uploadedOptionImageIds[mediaKey] || [];
                                const dtoImages = (optDto.images || [])
                                    .filter((img: any) => !!img.mediaFileId)
                                    .map((img: any, idx: number) => ({
                                        mediaFileId: img.mediaFileId,
                                        sortOrder: img.sortOrder ?? idx,
                                        isPrimary: img.isPrimary || false,
                                    }));

                                const allImages: Array<{
                                    mediaFileId: string;
                                    sortOrder: number;
                                    isPrimary: boolean;
                                }> = [
                                    ...uploadedImgIds.map((id, idx) => ({
                                        mediaFileId: id,
                                        sortOrder: idx,
                                        isPrimary: idx === 0 && dtoImages.length === 0,
                                    })),
                                    ...dtoImages.map((img) => ({
                                        ...img,
                                        sortOrder: img.sortOrder + uploadedImgIds.length,
                                    })),
                                ];

                                if (allImages.length > 8) {
                                    throw new BadRequestException(
                                        `Option "${optDto.name}" exceeds maximum of 8 images`,
                                    );
                                }

                                for (const img of allImages) {
                                    await this.validateMediaFiles(sellerId, [img.mediaFileId]);
                                    await tx.wholesaleVariantOptionImage.create({
                                        data: {
                                            optionId: option.id,
                                            mediaFileId: img.mediaFileId,
                                            sortOrder: img.sortOrder,
                                            isPrimary: img.isPrimary,
                                        },
                                    });
                                    await tx.mediaFile.update({
                                        where: { id: img.mediaFileId },
                                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                                    });
                                }

                                if (resolvedVideoFileId) {
                                    await tx.mediaFile.update({
                                        where: { id: resolvedVideoFileId },
                                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                                    });
                                }
                            }

                            options.push(option);
                        }
                    }

                    variantLevels.push({ ...level, options });
                }
            }

            // Update imageBearingLevelId
            if (imageBearingLevelId) {
                await tx.wholesaleVariableProduct.update({
                    where: { id: wholesaleVariableProduct.id },
                    data: { imageBearingLevelId },
                });
            }

            // Create per-variant combinations
            const variants: any[] = [];
            if (dto.variants && dto.variants.length > 0) {
                for (const variantDto of dto.variants) {
                    const variant = await this.createWholesaleVariant(
                        tx,
                        wholesaleVariableProduct.id,
                        variantDto,
                        optionMap,
                    );
                    variants.push(variant);
                }
            }

            return { product, wholesaleVariableProduct, variantLevels, variants };
        });

        this.logger.log(
            `Wholesale variable product created: ${result.product.productId || result.product.id}`,
        );

        return this.getProductById(result.product.id, sellerId);
    }

    // ============================================
    // UPDATE PRODUCT
    // ============================================

    async updateProduct(
        productId: string,
        sellerId: string,
        dto: UpdateWholesaleVariableProductDto,
        isDraft: boolean = false,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
        optionImageFiles: Record<string, Express.Multer.File[]> = {},
        optionVideoFiles: Record<string, Express.Multer.File> = {},
    ): Promise<WholesaleVariableProductResponseDto> {
        this.logger.log(`Updating wholesale variable product: ${productId}`);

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
            where: {
                OR: [{ productId }, { id: productId }],
            },
            include: {
                wholesaleVariableProduct: {
                    include: {
                        variantLevels: { include: { options: true } },
                        variants: true,
                    },
                },
            },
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
        if (dto.importCountryId) await this.validateCountry(dto.importCountryId);

        // Price tier validation and computation
        let computedTiers: any[] | undefined;
        let minimumOrderQuantity: number | undefined;

        if (dto.priceTiers && dto.priceTiers.length > 0) {
            const discountType =
                dto.discountType ||
                existingProduct.wholesaleVariableProduct!.discountType;
            this.validatePriceTiers(discountType, dto.priceTiers);
            computedTiers = this.computePriceTiers(discountType, dto.priceTiers);
            minimumOrderQuantity = this.deriveMOQ(discountType, computedTiers);

            // Stock vs MOQ check is only enforced when submitting for review
            if (!keepAsDraft) {
                const currentVariants = existingProduct.wholesaleVariableProduct!.variants;
                const currentTotalStock = currentVariants.reduce((sum: number, v: any) => sum + v.stock, 0);
                if (currentTotalStock < minimumOrderQuantity) {
                    throw new BadRequestException('Stock cannot be less than the minimum order quantity');
                }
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
                    ...(dto.categoryLevel3Id && { categoryLevel3Id: dto.categoryLevel3Id }),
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
                    ...(dto.whatInBox !== undefined && { whatInBox: (dto.whatInBox as any) || null }),
                    ...(dto.freeItems !== undefined && { freeItems: (dto.freeItems as any) || null }),
                    ...(dto.hasSizeGuide !== undefined && { hasSizeGuide: dto.hasSizeGuide }),
                    ...(dto.isImported !== undefined && { isImported: dto.isImported }),
                    ...(dto.importCountryId !== undefined && {
                        importCountryId: dto.importCountryId || null,
                    }),
                    ...(dto.estimatedShippingDays !== undefined && {
                        estimatedShippingDays: dto.estimatedShippingDays || null,
                    }),
                    ...(dto.warrantyType && { warrantyType: dto.warrantyType }),
                    ...(dto.warrantyPeriod !== undefined && {
                        warrantyPeriod: dto.warrantyPeriod || null,
                    }),
                    ...(dto.warrantyUnit !== undefined && { warrantyUnit: dto.warrantyUnit || null }),
                    ...(dto.warrantyPolicy !== undefined && {
                        warrantyPolicy: dto.warrantyPolicy || null,
                    }),
                    ...(dto.availability !== undefined && { availability: dto.availability }),
                    ...reviewResetFields,
                    lastEditedAt: new Date(),
                },
            });

            await tx.wholesaleVariableProduct.update({
                where: { id: existingProduct.wholesaleVariableProduct!.id },
                data: {
                    ...(dto.discountType && { discountType: dto.discountType }),
                    ...(computedTiers && { priceTiers: computedTiers as any }),
                    ...(minimumOrderQuantity !== undefined && { minimumOrderQuantity }),
                    ...(dto.defaultStock !== undefined && { defaultStock: dto.defaultStock }),
                    ...(dto.defaultHasSellerSku !== undefined && {
                        defaultHasSellerSku: dto.defaultHasSellerSku,
                    }),
                    ...(dto.defaultSellerSku !== undefined && {
                        defaultSellerSku: dto.defaultSellerSku || null,
                    }),
                    ...(dto.defaultPackageWeight !== undefined && {
                        defaultPackageWeight: dto.defaultPackageWeight
                            ? new Decimal(dto.defaultPackageWeight)
                            : null,
                    }),
                    ...(dto.defaultPackageLength !== undefined && {
                        defaultPackageLength: dto.defaultPackageLength
                            ? new Decimal(dto.defaultPackageLength)
                            : null,
                    }),
                    ...(dto.defaultPackageWidth !== undefined && {
                        defaultPackageWidth: dto.defaultPackageWidth
                            ? new Decimal(dto.defaultPackageWidth)
                            : null,
                    }),
                    ...(dto.defaultPackageHeight !== undefined && {
                        defaultPackageHeight: dto.defaultPackageHeight
                            ? new Decimal(dto.defaultPackageHeight)
                            : null,
                    }),
                },
            });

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

        this.logger.log(`Wholesale variable product updated: ${productId}`);

        // Delete replaced/removed video from R2 + DB if no longer used anywhere
        if (videoFileChanged && oldVideoFileId) {
            await this.mediaCenterService.deleteUnusedMediaFiles([oldVideoFileId]);
        }

        // Handle per-option image and video replacements
        const hasOptionFiles =
            Object.keys(optionImageFiles).length > 0 || Object.keys(optionVideoFiles).length > 0;

        if (hasOptionFiles) {
            const wholesaleVariableProduct = await this.prisma.wholesaleVariableProduct.findUnique({
                where: { id: existingProduct.wholesaleVariableProduct!.id },
                include: {
                    variantLevels: {
                        where: { hasImages: true },
                        include: {
                            options: {
                                orderBy: { sortOrder: 'asc' },
                                include: {
                                    images: { select: { id: true, mediaFileId: true } },
                                },
                            },
                        },
                    },
                },
            });

            const imageBearingLevel = wholesaleVariableProduct?.variantLevels?.[0];
            if (!imageBearingLevel) {
                this.logger.warn(
                    `updateProduct: optionImage_* files provided but no image-bearing level found for product ${existingProduct.id}`,
                );
            } else {
                const options = imageBearingLevel.options;

                // Upload new option images before transaction
                const uploadedOptionImageIds: Record<string, string[]> = {};
                for (const [optionIndex, imgFiles] of Object.entries(optionImageFiles)) {
                    if (imgFiles.length === 0) continue;
                    const result = await this.mediaCenterService.uploadFiles(sellerId, imgFiles, {
                        isPublic: true,
                        tags: ['variant-option-image'],
                    });
                    if (result.failed.length > 0) {
                        throw new BadRequestException(
                            `Failed to upload option image for optionIndex ${optionIndex}: ${result.failed[0].error}`,
                        );
                    }
                    uploadedOptionImageIds[optionIndex] = result.successful.map((r: any) => r.file.id);
                }

                // Upload new option videos before transaction
                const uploadedOptionVideoIds: Record<string, string> = {};
                for (const [optionIndex, vidFile] of Object.entries(optionVideoFiles)) {
                    const result = await this.mediaCenterService.uploadFiles(sellerId, [vidFile], {
                        isPublic: true,
                        tags: ['variant-option-video'],
                    });
                    if (result.failed.length > 0) {
                        throw new BadRequestException(
                            `Failed to upload option video for optionIndex ${optionIndex}: ${result.failed[0].error}`,
                        );
                    }
                    uploadedOptionVideoIds[optionIndex] = result.successful[0].file.id;
                }

                const oldOptionImageIds: string[] = [];
                const oldOptionVideoIds: string[] = [];

                await this.prisma.$transaction(async (tx) => {
                    for (const [optionIndexStr, newImageIds] of Object.entries(uploadedOptionImageIds)) {
                        const optionIndex = parseInt(optionIndexStr, 10);
                        const option = options[optionIndex];
                        if (!option) continue;

                        const oldIds = option.images.map((img) => img.mediaFileId);
                        oldOptionImageIds.push(...oldIds);

                        await tx.wholesaleVariantOptionImage.deleteMany({ where: { optionId: option.id } });
                        if (oldIds.length > 0) {
                            await tx.mediaFile.updateMany({
                                where: { id: { in: oldIds } },
                                data: { usageCount: { decrement: 1 } },
                            });
                        }

                        for (let i = 0; i < newImageIds.length; i++) {
                            await tx.wholesaleVariantOptionImage.create({
                                data: {
                                    optionId: option.id,
                                    mediaFileId: newImageIds[i],
                                    sortOrder: i,
                                    isPrimary: i === 0,
                                },
                            });
                        }
                        await tx.mediaFile.updateMany({
                            where: { id: { in: newImageIds } },
                            data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                        });
                    }

                    for (const [optionIndexStr, newVideoId] of Object.entries(uploadedOptionVideoIds)) {
                        const optionIndex = parseInt(optionIndexStr, 10);
                        const option = options[optionIndex];
                        if (!option) continue;

                        const fullOption = await tx.wholesaleVariantOption.findUnique({
                            where: { id: option.id },
                            select: { videoFileId: true },
                        });
                        if (fullOption?.videoFileId) {
                            oldOptionVideoIds.push(fullOption.videoFileId);
                            await tx.mediaFile.update({
                                where: { id: fullOption.videoFileId },
                                data: { usageCount: { decrement: 1 } },
                            });
                        }

                        await tx.wholesaleVariantOption.update({
                            where: { id: option.id },
                            data: { videoFileId: newVideoId, videoType: 'UPLOAD' },
                        });
                        await tx.mediaFile.update({
                            where: { id: newVideoId },
                            data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                        });
                    }
                });

                if (oldOptionImageIds.length > 0) {
                    await this.mediaCenterService.deleteUnusedMediaFiles(oldOptionImageIds);
                }
                if (oldOptionVideoIds.length > 0) {
                    await this.mediaCenterService.deleteUnusedMediaFiles(oldOptionVideoIds);
                }
            }
        }

        if (existingProduct.status === ProductStatus.APPROVED) {
            await this.cartValidationQueue.add('product-unavailable', { productId: existingProduct.id });
        }

        return this.getProductById(existingProduct.id, sellerId);
    }

    // ============================================
    // UPDATE SINGLE VARIANT
    // ============================================

    async updateVariant(
        variantId: string,
        sellerId: string,
        dto: UpdateWholesaleVariantDto,
    ): Promise<WholesaleProductVariantResponseDto> {
        this.logger.log(`Updating wholesale variant: ${variantId}`);

        const variant = await this.prisma.wholesaleProductVariant.findUnique({
            where: { id: variantId },
            include: {
                wholesaleVariableProduct: {
                    include: { product: true },
                },
            },
        });

        if (!variant) throw new NotFoundException('Variant not found');
        if (variant.wholesaleVariableProduct.product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to update this variant');
        }

        // Compute new volumetric weight if dimensions changed
        let volumetricWeight = variant.volumetricWeight;
        if (dto.packageLength !== undefined || dto.packageWidth !== undefined || dto.packageHeight !== undefined) {
            const l = dto.packageLength ?? Number(variant.packageLength);
            const w = dto.packageWidth ?? Number(variant.packageWidth);
            const h = dto.packageHeight ?? Number(variant.packageHeight);
            volumetricWeight = new Decimal(((l * w * h) / 5000).toFixed(3));
        }

        // Determine new status
        const stock = dto.stock !== undefined ? dto.stock : variant.stock;
        const availability =
            dto.availability !== undefined ? dto.availability : variant.availability;

        let status: ProductVariantStatus;
        if (!availability) {
            status = ProductVariantStatus.DISABLED;
        } else if (stock === 0) {
            status = ProductVariantStatus.OUT_OF_STOCK;
        } else {
            status = ProductVariantStatus.ACTIVE;
        }

        await this.prisma.wholesaleProductVariant.update({
            where: { id: variantId },
            data: {
                ...(dto.availability !== undefined && { availability: dto.availability }),
                ...(dto.stock !== undefined && { stock: dto.stock }),
                // Seller SKU — clear when hasSellerSku=false
                ...(dto.hasSellerSku === false && { hasSellerSku: false, sellerSku: null }),
                ...(dto.hasSellerSku === true && { hasSellerSku: true }),
                ...(dto.hasSellerSku !== false && dto.sellerSku !== undefined && {
                    sellerSku: dto.sellerSku || null,
                }),
                ...(dto.packageWeight !== undefined && {
                    packageWeight: new Decimal(dto.packageWeight),
                }),
                ...(dto.packageLength !== undefined && {
                    packageLength: new Decimal(dto.packageLength),
                }),
                ...(dto.packageWidth !== undefined && {
                    packageWidth: new Decimal(dto.packageWidth),
                }),
                ...(dto.packageHeight !== undefined && {
                    packageHeight: new Decimal(dto.packageHeight),
                }),
                volumetricWeight,
                status,
            },
        });

        return this.getVariantById(variantId);
    }

    // ============================================
    // BULK EDIT VARIANTS
    // ============================================

    async bulkEditVariants(
        productId: string,
        sellerId: string,
        dto: BulkUpdateWholesaleVariantsDto,
    ): Promise<WholesaleBulkEditResultDto> {
        this.logger.log(`Bulk editing wholesale variants for product: ${productId}`);

        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId }, { id: productId }],
            },
            include: {
                wholesaleVariableProduct: {
                    include: { variants: true },
                },
            },
        });

        if (!product) throw new NotFoundException('Product not found');
        if (product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to edit this product');
        }

        let variantsToUpdate = product.wholesaleVariableProduct!.variants;
        if (dto.variantIds && dto.variantIds.length > 0) {
            variantsToUpdate = variantsToUpdate.filter((v) =>
                dto.variantIds!.includes(v.id),
            );
        }

        const errors: { variantId: string; variantName: string; error: string }[] = [];
        let updatedCount = 0;

        for (const variant of variantsToUpdate) {
            try {
                if (dto.resetToDefaults) {
                    const defaults = product.wholesaleVariableProduct!;
                    const defStock = defaults.defaultStock ?? variant.stock;
                    const defW = defaults.defaultPackageWeight ?? variant.packageWeight;
                    const defL = defaults.defaultPackageLength ?? variant.packageLength;
                    const defWid = defaults.defaultPackageWidth ?? variant.packageWidth;
                    const defH = defaults.defaultPackageHeight ?? variant.packageHeight;
                    const vol = new Decimal(
                        ((Number(defL) * Number(defWid) * Number(defH)) / 5000).toFixed(3),
                    );
                    const availability = variant.availability;
                    let status: ProductVariantStatus;
                    if (!availability) {
                        status = ProductVariantStatus.DISABLED;
                    } else if (defStock === 0) {
                        status = ProductVariantStatus.OUT_OF_STOCK;
                    } else {
                        status = ProductVariantStatus.ACTIVE;
                    }

                    await this.prisma.wholesaleProductVariant.update({
                        where: { id: variant.id },
                        data: {
                            stock: defStock,
                            hasSellerSku: defaults.defaultHasSellerSku,
                            sellerSku: defaults.defaultSellerSku || null,
                            packageWeight: defW,
                            packageLength: defL,
                            packageWidth: defWid,
                            packageHeight: defH,
                            volumetricWeight: vol,
                            status,
                        },
                    });
                } else {
                    const updateData: any = {};

                    if (dto.availability !== undefined) updateData.availability = dto.availability;
                    if (dto.stock !== undefined) updateData.stock = dto.stock;

                    if (dto.hasSellerSku === false) {
                        updateData.hasSellerSku = false;
                        updateData.sellerSku = null;
                    } else if (dto.hasSellerSku === true) {
                        updateData.hasSellerSku = true;
                    }
                    if (dto.hasSellerSku !== false && dto.sellerSku !== undefined) {
                        updateData.sellerSku = dto.sellerSku || null;
                    }

                    if (dto.packageWeight !== undefined)
                        updateData.packageWeight = new Decimal(dto.packageWeight);
                    if (dto.packageLength !== undefined)
                        updateData.packageLength = new Decimal(dto.packageLength);
                    if (dto.packageWidth !== undefined)
                        updateData.packageWidth = new Decimal(dto.packageWidth);
                    if (dto.packageHeight !== undefined)
                        updateData.packageHeight = new Decimal(dto.packageHeight);

                    if (dto.packageLength && dto.packageWidth && dto.packageHeight) {
                        updateData.volumetricWeight = new Decimal(
                            ((dto.packageLength * dto.packageWidth * dto.packageHeight) / 5000).toFixed(3),
                        );
                    }

                    // Update status based on stock/availability
                    const newAvailability =
                        dto.availability !== undefined ? dto.availability : variant.availability;
                    const newStock = dto.stock !== undefined ? dto.stock : variant.stock;

                    if (!newAvailability) {
                        updateData.status = ProductVariantStatus.DISABLED;
                    } else if (newStock === 0) {
                        updateData.status = ProductVariantStatus.OUT_OF_STOCK;
                    } else {
                        updateData.status = ProductVariantStatus.ACTIVE;
                    }

                    if (Object.keys(updateData).length > 0) {
                        await this.prisma.wholesaleProductVariant.update({
                            where: { id: variant.id },
                            data: updateData,
                        });
                    }
                }

                updatedCount++;
            } catch (error: any) {
                errors.push({
                    variantId: variant.id,
                    variantName: variant.variantName,
                    error: error.message,
                });
            }
        }

        return new WholesaleBulkEditResultDto({
            success: errors.length === 0,
            updatedCount,
            failedCount: errors.length,
            errors,
        });
    }

    // ============================================
    // GET
    // ============================================

    async getProduct(
        productId: string,
        sellerId?: string,
    ): Promise<WholesaleVariableProductResponseDto> {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ productId }, { id: productId }],
            },
        });

        if (!product) throw new NotFoundException('Product not found');
        return this.getProductById(product.id, sellerId);
    }

    async listProducts(
        sellerId: string,
        query: WholesaleVariableProductQueryDto,
    ): Promise<PaginatedWholesaleVariableProductResponseDto> {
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
            productType: ProductType.WHOLESALE_VARIABLE,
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

        const total = await this.prisma.product.count({ where });

        const products = await this.prisma.product.findMany({
            where,
            include: {
                wholesaleVariableProduct: {
                    include: {
                        variantLevels: {
                            include: {
                                options: {
                                    include: {
                                        images: {
                                            include: { mediaFile: true },
                                            where: { isPrimary: true },
                                            take: 1,
                                        },
                                    },
                                    take: 1,
                                },
                            },
                            where: { hasImages: true },
                            take: 1,
                        },
                        variants: { select: { stock: true } },
                    },
                },
                images: {
                    include: { mediaFile: true },
                    where: { isPrimary: true },
                    take: 1,
                },
                categoryLevel3: true,
                brand: true,
            },
            orderBy: { [sortBy]: sortOrder },
            skip: (page - 1) * limit,
            take: limit,
        });

        // Apply in-memory discountType filter (field is on the related table)
        const filtered = discountType
            ? products.filter(
                  (p) => p.wholesaleVariableProduct?.discountType === discountType,
              )
            : products;

        const data = await Promise.all(filtered.map((p) => this.mapToListItemResponse(p)));

        return new PaginatedWholesaleVariableProductResponseDto(data, total, page, limit);
    }

    // ============================================
    // PRIVATE HELPERS — VARIANT CREATION
    // ============================================

    private async createWholesaleVariant(
        tx: any,
        wholesaleVariableProductId: string,
        variantDto: WholesaleVariantConfigDto | any,
        optionMap: Map<string, string>,
    ) {
        const combination = (variantDto.variantCombination?.split('|') || []).map((s: string) => s.trim());

        let level1OptionId: string | null = null;
        let level2OptionId: string | null = null;
        let level3OptionId: string | null = null;

        if (combination[0]) level1OptionId = optionMap.get(`1-${combination[0]}`) || null;
        if (combination[1]) level2OptionId = optionMap.get(`2-${combination[1]}`) || null;
        if (combination[2]) level3OptionId = optionMap.get(`3-${combination[2]}`) || null;

        const variantName = combination.join(', ');
        const variantSlug = variantName
            .toLowerCase()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-')
            .substring(0, 50);

        const packageWeight = variantDto.packageWeight || 0;
        const packageLength = variantDto.packageLength || 0;
        const packageWidth = variantDto.packageWidth || 0;
        const packageHeight = variantDto.packageHeight || 0;

        const volumetricWeight =
            packageLength && packageWidth && packageHeight
                ? (packageLength * packageWidth * packageHeight) / 5000
                : null;

        const stock = variantDto.stock || 0;
        const availability = variantDto.availability !== false;
        let status: ProductVariantStatus;
        if (!availability) {
            status = ProductVariantStatus.DISABLED;
        } else if (stock === 0) {
            status = ProductVariantStatus.OUT_OF_STOCK;
        } else {
            status = ProductVariantStatus.ACTIVE;
        }

        return tx.wholesaleProductVariant.create({
            data: {
                wholesaleVariableProductId,
                level1OptionId,
                level2OptionId,
                level3OptionId,
                variantName,
                variantSlug,
                availability,
                stock,
                lowStockThreshold: 5,
                hasSellerSku: variantDto.hasSellerSku || false,
                sellerSku: variantDto.hasSellerSku ? (variantDto.sellerSku || null) : null,
                packageWeight: new Decimal(packageWeight),
                packageLength: new Decimal(packageLength),
                packageWidth: new Decimal(packageWidth),
                packageHeight: new Decimal(packageHeight),
                volumetricWeight: volumetricWeight
                    ? new Decimal(volumetricWeight.toFixed(3))
                    : null,
                status,
            },
        });
    }

    // ============================================
    // PRIVATE HELPERS — PRICE TIERS
    // ============================================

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

        if (isCartonBased) {
            const unitsPerCarton = tiers[0].unitsPerCarton;
            if (!unitsPerCarton || unitsPerCarton < 1) {
                throw new BadRequestException('Tier 1: unitsPerCarton is required');
            }
            for (let i = 1; i < tiers.length; i++) {
                if (tiers[i].unitsPerCarton !== unitsPerCarton) {
                    throw new BadRequestException(
                        'Units per carton must remain the same across all tiers',
                    );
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
                    throw new BadRequestException(
                        'The minimum quantity for each tier must be higher than the previous tier',
                    );
            }

            if (isCartonBased) {
                if (!tier.minCartons || tier.minCartons < 1)
                    throw new BadRequestException(`${tierLabel}: minCartons is required and must be >= 1`);
                if (!tier.cartonPrice || tier.cartonPrice <= 0)
                    throw new BadRequestException(`${tierLabel}: cartonPrice is required and must be > 0`);
                if (!tier.unitsPerCarton || tier.unitsPerCarton < 1)
                    throw new BadRequestException(`${tierLabel}: unitsPerCarton is required and must be >= 1`);
                if (prev && tier.minCartons <= prev.minCartons!)
                    throw new BadRequestException(
                        'The minimum cartons for each tier must be higher than the previous tier',
                    );
            }

            switch (discountType) {
                case WholesaleDiscountType.FIXED_PRICE:
                    if (prev && tier.unitPrice! >= prev.unitPrice!)
                        throw new BadRequestException(
                            'The unit price for each tier must be lower than the previous tier',
                        );
                    break;
                case WholesaleDiscountType.DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0)
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    if (tier.discountAmount >= tier.unitPrice!)
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than unitPrice`);
                    {
                        const effectivePct = Math.round((tier.discountAmount / tier.unitPrice!) * 100);
                        if (effectivePct < 5 || effectivePct > 80)
                            throw new BadRequestException(
                                effectivePct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                            );
                    }
                    if (prev && tier.discountAmount <= prev.discountAmount!)
                        throw new BadRequestException(
                            'The discount amount for each tier must be higher than the previous tier',
                        );
                    break;
                case WholesaleDiscountType.DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage < 5)
                        throw new BadRequestException('Offer price must be at least 5% lower');
                    if (tier.discountPercentage > 80)
                        throw new BadRequestException('Offer price cannot be over 80%');
                    if (prev && tier.discountPercentage <= prev.discountPercentage!)
                        throw new BadRequestException(
                            'The discount percentage for each tier must be higher than the previous tier',
                        );
                    break;
                case WholesaleDiscountType.CARTON_FIXED_PRICE:
                    if (prev && tier.cartonPrice! >= prev.cartonPrice!)
                        throw new BadRequestException(
                            'The carton price for each tier must be lower than the previous tier',
                        );
                    break;
                case WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT:
                    if (!tier.discountAmount || tier.discountAmount <= 0)
                        throw new BadRequestException(`${tierLabel}: discountAmount is required and must be > 0`);
                    if (tier.discountAmount >= tier.cartonPrice!)
                        throw new BadRequestException(`${tierLabel}: discountAmount must be less than cartonPrice`);
                    {
                        const effectivePct = Math.round((tier.discountAmount / tier.cartonPrice!) * 100);
                        if (effectivePct < 5 || effectivePct > 80)
                            throw new BadRequestException(
                                effectivePct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                            );
                    }
                    if (prev && tier.discountAmount <= prev.discountAmount!)
                        throw new BadRequestException(
                            'The discount amount for each tier must be higher than the previous tier',
                        );
                    break;
                case WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE:
                    if (!tier.discountPercentage || tier.discountPercentage < 5)
                        throw new BadRequestException('Offer price must be at least 5% lower');
                    if (tier.discountPercentage > 80)
                        throw new BadRequestException('Offer price cannot be over 80%');
                    if (prev && tier.discountPercentage <= prev.discountPercentage!)
                        throw new BadRequestException(
                            'The discount percentage for each tier must be higher than the previous tier',
                        );
                    break;
            }
        }
    }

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
                    const finalUnitPrice = parseFloat((tier.unitPrice! - tier.discountAmount!).toFixed(2));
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
                    const finalCartonPrice = parseFloat(
                        (tier.cartonPrice! * (1 - tier.discountPercentage! / 100)).toFixed(2),
                    );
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
    // PRIVATE HELPERS — VALIDATORS
    // ============================================

    private async validateSeller(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { store: true },
        });
        if (!seller) throw new NotFoundException('Seller not found');
        if (!seller.isRegistrationComplete)
            throw new BadRequestException(
                'Please complete seller registration before creating products',
            );
        if (!seller.store)
            throw new BadRequestException('Store not found. Please contact support.');
        return seller;
    }

    private async validateCategory(categoryId: string) {
        const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
        if (!category) throw new BadRequestException('Category not found');
        if (!category.isActive) throw new BadRequestException('Category is not active');
        if (category.level !== 3)
            throw new BadRequestException('Category must be a Level 3 (leaf) category');
        return category;
    }

    private async validateBrand(brandId: string) {
        const brand = await this.prisma.brand.findUnique({ where: { id: brandId } });
        if (!brand) throw new BadRequestException('Brand not found');
        if (!brand.isActive) throw new BadRequestException('Brand is not active');
        return brand;
    }

    private async validateMediaFiles(sellerId: string, ids: string[]) {
        if (!ids || ids.length === 0) return [];
        const files = await this.prisma.mediaFile.findMany({ where: { id: { in: ids } } });
        if (files.length !== ids.length)
            throw new BadRequestException('Some media files not found');
        for (const file of files) {
            if (file.sellerId !== sellerId)
                throw new ForbiddenException(`Media file ${file.id} does not belong to you`);
            if (file.fileType !== 'IMAGE')
                throw new BadRequestException(`Media file ${file.id} is not an image`);
            if (file.processingStatus !== 'COMPLETED')
                throw new BadRequestException(`Media file ${file.id} is still processing`);
        }
        return files;
    }

    private async validateVideoFile(sellerId: string, videoId: string) {
        const file = await this.prisma.mediaFile.findUnique({ where: { id: videoId } });
        if (!file) throw new BadRequestException('Video file not found');
        if (file.sellerId !== sellerId)
            throw new ForbiddenException('Video file does not belong to you');
        if (file.fileType !== 'VIDEO') throw new BadRequestException('File is not a video');
        if (file.processingStatus !== 'COMPLETED')
            throw new BadRequestException('Video file is still processing');
        return file;
    }

    private async validateCountry(countryId: string) {
        const country = await this.prisma.country.findUnique({ where: { id: countryId } });
        if (!country) throw new BadRequestException('Import country not found');
        if (!country.isActive) throw new BadRequestException('Import country is not active');
        return country;
    }

    // ============================================
    // PRIVATE HELPERS — DATA FETCHING
    // ============================================

    private async getProductById(
        id: string,
        sellerId?: string,
    ): Promise<WholesaleVariableProductResponseDto> {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: {
                wholesaleVariableProduct: {
                    include: {
                        variantLevels: {
                            include: {
                                options: {
                                    include: {
                                        images: {
                                            include: { mediaFile: true },
                                            orderBy: { sortOrder: 'asc' },
                                        },
                                        videoFile: true,
                                    },
                                    orderBy: { sortOrder: 'asc' },
                                },
                            },
                            orderBy: { sortOrder: 'asc' },
                        },
                        variants: {
                            include: {
                                level1Option: true,
                                level2Option: true,
                                level3Option: true,
                            },
                            orderBy: { createdAt: 'asc' },
                        },
                    },
                },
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

    private async getVariantById(variantId: string): Promise<WholesaleProductVariantResponseDto> {
        const variant = await this.prisma.wholesaleProductVariant.findUnique({
            where: { id: variantId },
            include: {
                level1Option: true,
                level2Option: true,
                level3Option: true,
            },
        });

        if (!variant) throw new NotFoundException('Variant not found');
        return this.mapToVariantResponse(variant);
    }

    // ============================================
    // PRIVATE HELPERS — RESPONSE MAPPERS
    // ============================================

    private async mapToProductResponse(product: any): Promise<WholesaleVariableProductResponseDto> {
        const wvp = product.wholesaleVariableProduct;
        const variants = wvp?.variants || [];
        const totalStock = variants.reduce((sum: number, v: any) => sum + v.stock, 0);

        return new WholesaleVariableProductResponseDto({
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
            discountType: wvp?.discountType || WholesaleDiscountType.FIXED_PRICE,
            priceTiers: (wvp?.priceTiers as any[]) || [],
            minimumOrderQuantity: wvp?.minimumOrderQuantity || 1,
            imageBearingLevelId: wvp?.imageBearingLevelId || null,
            defaultStock: wvp?.defaultStock ?? null,
            defaultHasSellerSku: wvp?.defaultHasSellerSku || false,
            defaultSellerSku: wvp?.defaultSellerSku || null,
            defaultPackageWeight: wvp?.defaultPackageWeight
                ? Number(wvp.defaultPackageWeight)
                : null,
            defaultPackageLength: wvp?.defaultPackageLength
                ? Number(wvp.defaultPackageLength)
                : null,
            defaultPackageWidth: wvp?.defaultPackageWidth
                ? Number(wvp.defaultPackageWidth)
                : null,
            defaultPackageHeight: wvp?.defaultPackageHeight
                ? Number(wvp.defaultPackageHeight)
                : null,
            variantLevels: await Promise.all(
                (wvp?.variantLevels || []).map(
                    async (level: any) =>
                        new WholesaleVariantLevelResponseDto({
                            id: level.id,
                            name: level.name,
                            sortOrder: level.sortOrder,
                            hasImages: level.hasImages,
                            options: await Promise.all(
                                level.options.map(
                                    async (opt: any) =>
                                        new WholesaleVariantOptionResponseDto({
                                            id: opt.id,
                                            name: opt.name,
                                            sortOrder: opt.sortOrder,
                                            images: await Promise.all(
                                                opt.images.map(
                                                    async (img: any) =>
                                                        new WholesaleVariantOptionImageResponseDto({
                                                            id: img.id,
                                                            mediaFileId: img.mediaFileId,
                                                            mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(img.mediaFile)) || '',
                                                            sortOrder: img.sortOrder,
                                                            isPrimary: img.isPrimary,
                                                        }),
                                                ),
                                            ),
                                            videoType: opt.videoType || null,
                                            videoUrl: opt.videoUrl || null,
                                            videoFileId: opt.videoFileId || null,
                                            videoFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(opt.videoFile)) || null,
                                        }),
                                ),
                            ),
                        }),
                ),
            ),
            variants: variants.map((v: any) => this.mapToVariantResponse(v)),
            totalVariants: variants.length,
            totalStock,
            images: await Promise.all(
                (product.images || []).map(
                    async (img: any) =>
                        new WholesaleVariantOptionImageResponseDto({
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
                      (spec: any) =>
                          new WholesaleVariableSpecificationResponseDto({
                              name: spec.name,
                              value: spec.value,
                          }),
                  )
                : [],
            overview: product.overview,
            whatInBox: product.whatInBox
                ? (product.whatInBox as any[]).map(
                      (item: any) =>
                          new WholesaleBoxItemResponseDto({
                              name: item.name,
                              quantity: item.quantity,
                          }),
                  )
                : null,
            freeItems: product.freeItems
                ? (product.freeItems as any[]).map(
                      (item: any) =>
                          new WholesaleBoxItemResponseDto({
                              name: item.name,
                              quantity: item.quantity,
                          }),
                  )
                : null,
            isImported: product.isImported,
            importCountryId: product.importCountryId,
            importCountryName: product.importCountry?.name || null,
            estimatedShippingDays: product.estimatedShippingDays,
            warrantyType: product.warrantyType,
            warrantyPeriod: product.warrantyPeriod,
            warrantyUnit: product.warrantyUnit,
            warrantyPolicy: product.warrantyPolicy,
            reviewedBy: product.reviewedBy,
            reviewedAt: product.reviewedAt,
            reviewNotes: product.reviewNotes,
            rejectionReasons: product.rejectionReasons,
            rejectionCustomReason: product.rejectionCustomReason,
            sellerId: product.sellerId,
            storeId: product.storeId,
            storeName: product.seller?.store?.storeName || '',
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
            submittedAt: product.submittedAt,
            approvedAt: product.approvedAt,
            rejectedAt: product.rejectedAt,
            lastEditedAt: product.lastEditedAt,
        });
    }

    private mapToVariantResponse(variant: any): WholesaleProductVariantResponseDto {
        return new WholesaleProductVariantResponseDto({
            id: variant.id,
            variantName: variant.variantName,
            variantSlug: variant.variantSlug,
            level1OptionId: variant.level1OptionId,
            level1OptionName: variant.level1Option?.name || null,
            level2OptionId: variant.level2OptionId,
            level2OptionName: variant.level2Option?.name || null,
            level3OptionId: variant.level3OptionId,
            level3OptionName: variant.level3Option?.name || null,
            availability: variant.availability,
            stock: variant.stock,
            lowStockThreshold: variant.lowStockThreshold,
            hasSellerSku: variant.hasSellerSku,
            sellerSku: variant.sellerSku,
            packageWeight: Number(variant.packageWeight),
            packageLength: Number(variant.packageLength),
            packageWidth: Number(variant.packageWidth),
            packageHeight: Number(variant.packageHeight),
            volumetricWeight: variant.volumetricWeight ? Number(variant.volumetricWeight) : null,
            status: variant.status,
            createdAt: variant.createdAt,
            updatedAt: variant.updatedAt,
        });
    }

    private async mapToListItemResponse(product: any): Promise<WholesaleVariableProductListItemResponseDto> {
        const wvp = product.wholesaleVariableProduct;
        const variants = wvp?.variants || [];
        const totalStock = variants.reduce((sum: number, v: any) => sum + v.stock, 0);

        // Primary image — prefer variant option image, fallback to product-level
        let primaryImage = null;
        if (wvp?.variantLevels?.[0]?.options?.[0]?.images?.[0]) {
            const img = wvp.variantLevels[0].options[0].images[0];
            primaryImage = {
                mediaFileId: img.mediaFileId,
                mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(img.mediaFile)) || '',
            };
        } else if (product.images?.[0]) {
            const img = product.images[0];
            primaryImage = {
                mediaFileId: img.mediaFileId,
                mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(img.mediaFile)) || '',
            };
        }

        return new WholesaleVariableProductListItemResponseDto({
            id: product.id,
            productId: product.productId,
            title: product.title,
            slug: product.slug,
            status: product.status,
            availability: product.availability,
            primaryImage,
            categoryName: product.categoryLevel3?.name || '',
            brandName: product.brand?.name || product.brandName,
            discountType: wvp?.discountType || WholesaleDiscountType.FIXED_PRICE,
            minimumOrderQuantity: wvp?.minimumOrderQuantity || 1,
            totalVariants: variants.length,
            totalStock,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
        });
    }
}
