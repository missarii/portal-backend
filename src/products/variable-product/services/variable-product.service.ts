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
    CreateVariableProductDto,
    CreateVariableProductDraftDto,
    UpdateVariableProductDto,
    UpdateVariantDto,
    BulkEditVariantsDto,
    VariableProductQueryDto,
    VariableProductResponseDto,
    VariableProductListItemResponseDto,
    PaginatedVariableProductResponseDto,
    ProductVariantResponseDto,
    VariantLevelResponseDto,
    VariantOptionResponseDto,
    VariantOptionImageResponseDto,
    BoxItemResponseDto,
    SpecificationResponseDto,
    BulkEditResultDto,
    VariantConfigDto,
} from '../dto';
import {
    ProductStatus,
    ProductType,
    ProductVariantStatus,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { validateOfferDates } from '../../shared/offer-date.util';

/**
 * Variable Product Service
 * Handles all business logic for variable (multi-variant) products
 *
 * Key Features:
 * - Variant level management (1-3 levels: Color, Size, Material)
 * - Variant combination generation (cartesian product)
 * - Bulk edit for pricing/stock
 * - Individual variant customization
 * - Variant-specific info overrides
 */
@Injectable()
export class VariableProductService {
    private readonly logger = new Logger(VariableProductService.name);

    // Maximum variants allowed per product
    private readonly MAX_VARIANTS = 1000;

    constructor(
        private prisma: PrismaService,
        private productIdGenerator: ProductIdGeneratorService,
        private mediaCenterService: MediaCenterService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    /**
     * Create a new variable product (Save as Draft OR Publish for Review)
     */
    async createProduct(
        sellerId: string,
        dto: CreateVariableProductDto | CreateVariableProductDraftDto,
        isDraft: boolean = true,
        videoFile?: Express.Multer.File,
        sizeGuideImageFile?: Express.Multer.File,
        optionImageFiles: Record<string, Express.Multer.File[]> = {},
        optionVideoFiles: Record<string, Express.Multer.File> = {},
        productImageFiles: Express.Multer.File[] = [],
    ): Promise<VariableProductResponseDto> {
        this.logger.log(`Creating variable product for seller: ${sellerId}`);

        // Validate seller exists and registration is complete
        const seller = await this.validateSeller(sellerId);

        // Validate category
        await this.validateCategory(dto.categoryLevel3Id);

        // Validate brand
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

        // Validate variant configuration for publishing
        if (!isDraft) {
            this.validateVariantConfiguration(dto as CreateVariableProductDto);
        }

        // Handle video upload
        let videoFileId: string | null = null;
        if (videoFile) {
            this.logger.log('Uploading video file for product');
            const videoUploadResult = await this.mediaCenterService.uploadFiles(
                sellerId,
                [videoFile],
                { isPublic: true, tags: ['product-video'] },
            );

            if (videoUploadResult.failed.length > 0) {
                throw new BadRequestException(`Failed to upload video: ${videoUploadResult.failed[0].error}`);
            }

            videoFileId = videoUploadResult.successful[0].file.id;
        } else if (dto.videoId) {
            await this.validateVideoFile(sellerId, dto.videoId);
            videoFileId = dto.videoId;
        }

        // Handle size guide image upload
        let sizeGuideImageId: string | null = null;
        if (sizeGuideImageFile) {
            this.logger.log('Uploading size guide image');
            const sizeGuideUploadResult = await this.mediaCenterService.uploadFiles(
                sellerId,
                [sizeGuideImageFile],
                { isPublic: true, tags: ['size-guide'] },
            );

            if (sizeGuideUploadResult.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload size guide image: ${sizeGuideUploadResult.failed[0].error}`,
                );
            }

            sizeGuideImageId = sizeGuideUploadResult.successful[0].file.id;
        }

        // Upload option images (direct file uploads) before transaction
        // Key format: "{levelIndex}_{optionIndex}" matching optionImage_{li}_{oi} field names
        const uploadedOptionImageIds: Record<string, string[]> = {};
        for (const [key, imgFiles] of Object.entries(optionImageFiles)) {
            if (imgFiles.length > 0) {
                const result = await this.mediaCenterService.uploadFiles(
                    sellerId,
                    imgFiles,
                    { isPublic: true, tags: ['variant-option-image'] },
                );
                uploadedOptionImageIds[key] = result.successful.map((r: any) => r.file.id);
                if (result.failed.length > 0) {
                    throw new BadRequestException(
                        `Failed to upload option image: ${result.failed[0].error}`,
                    );
                }
            }
        }

        // Upload product-level images (used when no variant level has hasImages=true)
        const uploadedProductImageIds: string[] = [];
        if (productImageFiles.length > 0) {
            this.logger.log(`Uploading ${productImageFiles.length} product image(s)`);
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

        // Merge with media center imageIds from DTO
        const dtoImageIds: string[] = (dto as any).imageIds || [];
        const allProductImageIds = [...uploadedProductImageIds, ...dtoImageIds];

        // Validate total image count
        if (allProductImageIds.length > 8) {
            throw new BadRequestException(
                `Too many product images (${allProductImageIds.length} provided). Maximum 8 allowed.`,
            );
        }

        // Upload option videos (direct file uploads) before transaction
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
                throw new BadRequestException(
                    `Failed to upload option video: ${result.failed[0]?.error}`,
                );
            }
        }

        // Validate import country if provided
        if (dto.importCountryId) {
            await this.validateCountry(dto.importCountryId);
        }

        // Generate product ID only when publishing
        const productId = isDraft ? null : await this.productIdGenerator.generateProductId();
        const slug = this.productIdGenerator.generateSlug(dto.title, productId);
        const titleLower = dto.title.toLowerCase();

        const productStatus = isDraft ? ProductStatus.DRAFT : ProductStatus.PENDING;
        const submittedAt = !isDraft ? new Date() : null;

        // Create product in transaction
        const result = await this.prisma.$transaction(async (tx) => {
            // Create base product
            const product = await tx.product.create({
                data: {
                    productId,
                    productType: ProductType.VARIABLE,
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
                await this.validateMediaFiles(sellerId, allProductImageIds);
                for (let i = 0; i < allProductImageIds.length; i++) {
                    await tx.productImage.create({
                        data: {
                            productId: product.id,
                            mediaFileId: allProductImageIds[i],
                            sortOrder: i,
                            isPrimary: i === 0,
                        },
                    });
                    await tx.mediaFile.update({
                        where: { id: allProductImageIds[i] },
                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                    });
                }
            }

            // Create variable product specific data
            const variableProduct = await tx.variableProduct.create({
                data: {
                    productId: product.id,
                    changeTitleWithVariant: dto.changeTitleWithVariant || false,
                    defaultPrice: dto.defaultPrice ? new Decimal(dto.defaultPrice) : null,
                    defaultOfferPrice: dto.defaultOfferPrice ? new Decimal(dto.defaultOfferPrice) : null,
                    defaultOfferValidFrom: dto.defaultOfferValidFrom ? new Date(dto.defaultOfferValidFrom) : null,
                    defaultOfferValidTo: dto.defaultOfferValidTo ? new Date(dto.defaultOfferValidTo) : null,
                    defaultStock: dto.defaultStock || 0,
                    defaultPurchaseLimit: dto.defaultPurchaseLimit || null,
                    defaultPackageWeight: dto.defaultPackageWeight ? new Decimal(dto.defaultPackageWeight) : null,
                    defaultPackageLength: dto.defaultPackageLength ? new Decimal(dto.defaultPackageLength) : null,
                    defaultPackageWidth: dto.defaultPackageWidth ? new Decimal(dto.defaultPackageWidth) : null,
                    defaultPackageHeight: dto.defaultPackageHeight ? new Decimal(dto.defaultPackageHeight) : null,
                },
            });

            // Create variant levels and options
            const variantLevels: any[] = [];
            const optionMap = new Map<string, string>(); // "levelIndex-optionName" -> optionId

            if (dto.variantLevels && dto.variantLevels.length > 0) {
                let imageBearingLevelId: string | null = null;

                for (let levelIndex = 0; levelIndex < dto.variantLevels.length; levelIndex++) {
                    const levelDto = dto.variantLevels[levelIndex];
                    const level = await tx.variantLevel.create({
                        data: {
                            variableProductId: variableProduct.id,
                            name: levelDto.name || '',
                            sortOrder: levelDto.sortOrder || 1,
                            hasImages: levelDto.hasImages || false,
                        },
                    });

                    if (levelDto.hasImages) {
                        imageBearingLevelId = level.id;
                    }

                    // Create options for this level
                    const options: any[] = [];
                    if (levelDto.options && levelDto.options.length > 0) {
                        for (let optIndex = 0; optIndex < levelDto.options.length; optIndex++) {
                            const optDto = levelDto.options[optIndex];
                            // Images and videos are both scoped to the image-bearing level only
                            // (hasImages=true). Key is just optionIndex for both fields.
                            const mediaKey = `${optIndex}`;

                            // Resolve video — only applies on the image-bearing level
                            // Priority: direct upload > DTO videoFileId > DTO videoUrl (YouTube)
                            const uploadedVideoId = levelDto.hasImages
                                ? (uploadedOptionVideoIds[mediaKey] || null)
                                : null;
                            const resolvedVideoFileId = uploadedVideoId || optDto.videoFileId || null;
                            const resolvedVideoType = resolvedVideoFileId
                                ? 'UPLOAD'
                                : (optDto.videoType || null);
                            const resolvedVideoUrl =
                                resolvedVideoType === 'YOUTUBE' ? (optDto.videoUrl || null) : null;

                            // Validate media center video if provided via DTO (not direct upload)
                            if (optDto.videoFileId && !uploadedVideoId) {
                                await this.validateVideoFile(sellerId, optDto.videoFileId);
                            }

                            const option = await tx.variantOption.create({
                                data: {
                                    variantLevelId: level.id,
                                    name: optDto.name || '',
                                    sortOrder: optDto.sortOrder ?? optIndex,
                                    videoType: resolvedVideoType as any,
                                    videoUrl: resolvedVideoUrl,
                                    videoFileId: resolvedVideoFileId,
                                },
                            });

                            optionMap.set(`${levelDto.sortOrder}-${optDto.name}`, option.id);

                            // Build merged image list — only for image-bearing level.
                            // Other levels get no images regardless of what was uploaded.
                            const uploadedImgIds = levelDto.hasImages
                                ? (uploadedOptionImageIds[mediaKey] || [])
                                : [];
                            const dtoImageIds: Array<{ mediaFileId: string; sortOrder: number; isPrimary: boolean }> =
                                levelDto.hasImages
                                    ? (optDto.images || [])
                                          .filter((img: any) => !!img.mediaFileId)
                                          .map((img: any, idx: number) => ({
                                              mediaFileId: img.mediaFileId,
                                              sortOrder: img.sortOrder ?? idx,
                                              isPrimary: img.isPrimary || false,
                                          }))
                                    : [];

                            // Merge: uploaded first (auto sortOrder), then DTO selections
                            const allImages: Array<{ mediaFileId: string; sortOrder: number; isPrimary: boolean }> = [
                                ...uploadedImgIds.map((id, idx) => ({
                                    mediaFileId: id,
                                    sortOrder: idx,
                                    isPrimary: idx === 0 && dtoImageIds.length === 0,
                                })),
                                ...dtoImageIds.map((img) => ({
                                    ...img,
                                    sortOrder: img.sortOrder + uploadedImgIds.length,
                                })),
                            ];

                            if (allImages.length > 8) {
                                throw new BadRequestException(
                                    `Option "${optDto.name}" exceeds maximum of 8 images (${allImages.length} provided)`,
                                );
                            }

                            // Create option images
                            for (const img of allImages) {
                                await this.validateMediaFiles(sellerId, [img.mediaFileId]);

                                await tx.variantOptionImage.create({
                                    data: {
                                        variantOptionId: option.id,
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

                            // Track video file usage
                            if (resolvedVideoFileId) {
                                await tx.mediaFile.update({
                                    where: { id: resolvedVideoFileId },
                                    data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                                });
                            }

                            options.push(option);
                        }
                    }

                    variantLevels.push({ ...level, options });
                }

                // Update variable product with image bearing level
                if (imageBearingLevelId) {
                    await tx.variableProduct.update({
                        where: { id: variableProduct.id },
                        data: { imageBearingLevelId },
                    });
                }
            }

            // Build a lookup map for variantInfo by variantCombination
            const variantInfoMap = new Map<string, any>();
            if ((dto as any).variantInfo && (dto as any).variantInfo.length > 0) {
                for (const info of (dto as any).variantInfo) {
                    if (info.variantCombination) {
                        variantInfoMap.set(info.variantCombination, info);
                    }
                }
            }

            // Create product variants (merge pricing + info by variantCombination)
            const variants: any[] = [];
            if (dto.variants && dto.variants.length > 0) {
                for (const variantDto of dto.variants) {
                    // Merge custom info from variantInfo if provided for this combination
                    const infoOverride = variantInfoMap.get(variantDto.variantCombination) || {};
                    const mergedDto = { ...variantDto, ...infoOverride };
                    const variant = await this.createProductVariant(
                        tx,
                        variableProduct.id,
                        mergedDto,
                        optionMap,
                        dto.title,
                        dto.changeTitleWithVariant || false,
                    );
                    variants.push(variant);
                }
            }

            return { product, variableProduct, variantLevels, variants };
        });

        this.logger.log(`Variable product created with ID: ${result.product.productId || result.product.id}`);

        return this.getProductById(result.product.id, sellerId);
    }

    /**
     * Create a single product variant
     */
    private async createProductVariant(
        tx: any,
        variableProductId: string,
        variantDto: VariantConfigDto | any,
        optionMap: Map<string, string>,
        baseTitle: string,
        changeTitleWithVariant: boolean,
    ) {
        // Parse variant combination (e.g., "Red|Small|Cotton")
        const combination = (variantDto.variantCombination?.split('|') || []).map((s: string) => s.trim());

        // Map option names to IDs
        let level1OptionId: string | null = null;
        let level2OptionId: string | null = null;
        let level3OptionId: string | null = null;

        if (combination[0]) {
            level1OptionId = optionMap.get(`1-${combination[0]}`) || null;
        }
        if (combination[1]) {
            level2OptionId = optionMap.get(`2-${combination[1]}`) || null;
        }
        if (combination[2]) {
            level3OptionId = optionMap.get(`3-${combination[2]}`) || null;
        }

        // Generate variant name
        const variantName = combination.join(', ');

        // Generate custom title — seller-provided takes priority, fallback to auto-generated
        const customTitle =
            variantDto.customTitle ||
            (changeTitleWithVariant ? `${baseTitle}, ${variantName}` : null);

        // Generate variant slug
        const variantSlug = variantName
            .toLowerCase()
            .replace(/[^\w\s-]/g, '')
            .replace(/\s+/g, '-')
            .substring(0, 50);

        // Calculate volumetric weight
        const volumetricWeight =
            variantDto.packageLength && variantDto.packageWidth && variantDto.packageHeight
                ? (variantDto.packageLength * variantDto.packageWidth * variantDto.packageHeight) / 5000
                : null;

        // Calculate discount percentage (only when hasOfferPrice is explicitly true)
        const effectiveOfferPrice = variantDto.hasOfferPrice ? variantDto.offerPrice : undefined;
        const discountPercentage =
            effectiveOfferPrice && variantDto.price
                ? Math.round(((variantDto.price - effectiveOfferPrice) / variantDto.price) * 100)
                : null;

        if (discountPercentage !== null && (discountPercentage < 5 || discountPercentage > 80)) {
            throw new BadRequestException(
                discountPercentage < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
            );
        }

        if (effectiveOfferPrice) {
            validateOfferDates(variantDto.offerValidFrom, variantDto.offerValidTo);
        }

        // Determine if variant has custom info
        const hasCustomInfo = !!(
            variantDto.customTitle ||
            variantDto.customHighlights?.length ||
            variantDto.customSpecifications ||
            variantDto.customOverview ||
            variantDto.customWhatInBox ||
            variantDto.customFreeItems ||
            variantDto.customWarrantyType
        );

        return tx.productVariant.create({
            data: {
                variableProductId,
                level1OptionId,
                level2OptionId,
                level3OptionId,
                variantName,
                variantSlug,
                customTitle,
                price: new Decimal(variantDto.price || 0),
                offerPrice: effectiveOfferPrice ? new Decimal(effectiveOfferPrice) : null,
                offerValidFrom: effectiveOfferPrice && variantDto.offerValidFrom ? new Date(variantDto.offerValidFrom) : null,
                offerValidTo: effectiveOfferPrice && variantDto.offerValidTo ? new Date(variantDto.offerValidTo) : null,
                stock: variantDto.stock || 0,
                lowStockThreshold: 5,
                purchaseLimit: variantDto.hasPurchaseLimit ? (variantDto.purchaseLimit || null) : null,
                sellerSku: variantDto.hasSellerSku ? (variantDto.sellerSku || null) : null,
                packageWeight: new Decimal(variantDto.packageWeight || 0),
                packageLength: new Decimal(variantDto.packageLength || 0),
                packageWidth: new Decimal(variantDto.packageWidth || 0),
                packageHeight: new Decimal(variantDto.packageHeight || 0),
                volumetricWeight: volumetricWeight ? new Decimal(volumetricWeight.toFixed(3)) : null,
                discountPercentage,
                customHighlights: variantDto.customHighlights || [],
                customSpecifications: variantDto.customSpecifications || null,
                customOverview: variantDto.customOverview || null,
                customWhatInBox: variantDto.customWhatInBox || null,
                customFreeItems: variantDto.customFreeItems || null,
                customWarrantyType: variantDto.customWarrantyType || null,
                customWarrantyPeriod: variantDto.customWarrantyPeriod || null,
                customWarrantyUnit: variantDto.customWarrantyUnit || null,
                customWarrantyPolicy: variantDto.customWarrantyPolicy || null,
                hasCustomInfo,
                isEnabled: variantDto.isEnabled !== false,
                status: variantDto.stock > 0 ? ProductVariantStatus.ACTIVE : ProductVariantStatus.OUT_OF_STOCK,
            },
        });
    }

    /**
     * Update a variable product
     */
    async updateProduct(
        productId: string,
        sellerId: string,
        dto: UpdateVariableProductDto,
        isDraft: boolean = false,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
        optionImageFiles: Record<string, Express.Multer.File[]> = {},
        optionVideoFiles: Record<string, Express.Multer.File> = {},
    ): Promise<VariableProductResponseDto> {
        this.logger.log(`Updating variable product: ${productId}`);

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
                OR: [
                    { productId },
                    { id: productId },
                ],
            },
            include: {
                variableProduct: {
                    include: {
                        variantLevels: {
                            include: { options: true },
                        },
                        variants: true,
                    },
                },
            },
        });

        if (!existingProduct) {
            throw new NotFoundException('Product not found');
        }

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

        // Validate updated data
        if (dto.categoryLevel3Id) {
            await this.validateCategory(dto.categoryLevel3Id);
        }

        if (dto.brandId) {
            await this.validateBrand(dto.brandId);
        }

        // Pricing validation is only enforced when submitting for review
        if (!keepAsDraft && dto.defaultPrice && dto.defaultOfferPrice) {
            const pct = Math.round(((dto.defaultPrice - dto.defaultOfferPrice) / dto.defaultPrice) * 100);
            if (pct < 5 || pct > 80) {
                throw new BadRequestException(
                    pct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                );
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

        // Update product in transaction
        await this.prisma.$transaction(async (tx) => {
            // Update base product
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
                    ...(dto.whatInBox !== undefined && { whatInBox: dto.whatInBox as any || null }),
                    ...(dto.freeItems !== undefined && { freeItems: dto.freeItems as any || null }),
                    ...(dto.hasSizeGuide !== undefined && { hasSizeGuide: dto.hasSizeGuide }),
                    ...(dto.isImported !== undefined && { isImported: dto.isImported }),
                    ...(dto.importCountryId !== undefined && { importCountryId: dto.importCountryId || null }),
                    ...(dto.estimatedShippingDays !== undefined && {
                        estimatedShippingDays: dto.estimatedShippingDays || null,
                    }),
                    ...(dto.warrantyType && { warrantyType: dto.warrantyType }),
                    ...(dto.warrantyPeriod !== undefined && { warrantyPeriod: dto.warrantyPeriod || null }),
                    ...(dto.warrantyUnit !== undefined && { warrantyUnit: dto.warrantyUnit || null }),
                    ...(dto.warrantyPolicy !== undefined && { warrantyPolicy: dto.warrantyPolicy || null }),
                    ...(dto.availability !== undefined && { availability: dto.availability }),
                    ...reviewResetFields,
                    lastEditedAt: new Date(),
                },
            });

            // Update variable product settings
            await tx.variableProduct.update({
                where: { id: existingProduct.variableProduct!.id },
                data: {
                    ...(dto.changeTitleWithVariant !== undefined && {
                        changeTitleWithVariant: dto.changeTitleWithVariant,
                    }),
                    ...(dto.defaultPrice !== undefined && {
                        defaultPrice: dto.defaultPrice ? new Decimal(dto.defaultPrice) : null,
                    }),
                    ...(dto.defaultOfferPrice !== undefined && {
                        defaultOfferPrice: dto.defaultOfferPrice ? new Decimal(dto.defaultOfferPrice) : null,
                    }),
                    ...(dto.defaultStock !== undefined && { defaultStock: dto.defaultStock }),
                    ...(dto.defaultPurchaseLimit !== undefined && {
                        defaultPurchaseLimit: dto.defaultPurchaseLimit || null,
                    }),
                    ...(dto.defaultPackageWeight !== undefined && {
                        defaultPackageWeight: dto.defaultPackageWeight ? new Decimal(dto.defaultPackageWeight) : null,
                    }),
                    ...(dto.defaultPackageLength !== undefined && {
                        defaultPackageLength: dto.defaultPackageLength ? new Decimal(dto.defaultPackageLength) : null,
                    }),
                    ...(dto.defaultPackageWidth !== undefined && {
                        defaultPackageWidth: dto.defaultPackageWidth ? new Decimal(dto.defaultPackageWidth) : null,
                    }),
                    ...(dto.defaultPackageHeight !== undefined && {
                        defaultPackageHeight: dto.defaultPackageHeight ? new Decimal(dto.defaultPackageHeight) : null,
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

        this.logger.log(`Variable product updated: ${productId}`);

        // Delete replaced/removed video from R2 + DB if no longer used anywhere
        if (videoFileChanged && oldVideoFileId) {
            await this.mediaCenterService.deleteUnusedMediaFiles([oldVideoFileId]);
        }

        // Handle per-option image and video replacements
        const hasOptionFiles =
            Object.keys(optionImageFiles).length > 0 || Object.keys(optionVideoFiles).length > 0;

        if (hasOptionFiles) {
            // Load the image-bearing level and its options to map optionIndex → VariantOption
            const variableProduct = await this.prisma.variableProduct.findUnique({
                where: { id: existingProduct.variableProduct!.id },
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

            const imageBearingLevel = variableProduct?.variantLevels?.[0];
            if (!imageBearingLevel) {
                this.logger.warn(
                    `updateProduct: optionImage_* files provided but no image-bearing level found for product ${existingProduct.id}`,
                );
            } else {
                const options = imageBearingLevel.options; // sorted by sortOrder

                // Upload all new option image files before the transaction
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

                // Upload all new option video files before the transaction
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

                // Collect old media IDs for R2 cleanup after the transaction
                const oldOptionImageIds: string[] = [];
                const oldOptionVideoIds: string[] = [];

                await this.prisma.$transaction(async (tx) => {
                    for (const [optionIndexStr, newImageIds] of Object.entries(uploadedOptionImageIds)) {
                        const optionIndex = parseInt(optionIndexStr, 10);
                        const option = options[optionIndex];
                        if (!option) continue;

                        // Collect old image IDs for cleanup
                        const oldIds = option.images.map((img) => img.mediaFileId);
                        oldOptionImageIds.push(...oldIds);

                        // Remove old VariantOptionImage records + decrement usageCount
                        await tx.variantOptionImage.deleteMany({ where: { variantOptionId: option.id } });
                        if (oldIds.length > 0) {
                            await tx.mediaFile.updateMany({
                                where: { id: { in: oldIds } },
                                data: { usageCount: { decrement: 1 } },
                            });
                        }

                        // Create new VariantOptionImage records + increment usageCount
                        for (let i = 0; i < newImageIds.length; i++) {
                            await tx.variantOptionImage.create({
                                data: {
                                    variantOptionId: option.id,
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

                        // Capture old video for cleanup
                        const fullOption = await tx.variantOption.findUnique({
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

                        await tx.variantOption.update({
                            where: { id: option.id },
                            data: {
                                videoFileId: newVideoId,
                                videoType: 'UPLOAD',
                            },
                        });
                        await tx.mediaFile.update({
                            where: { id: newVideoId },
                            data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                        });
                    }
                });

                // Clean up replaced option images and videos from R2 + DB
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

    /**
     * Update a single variant
     */
    async updateVariant(
        variantId: string,
        sellerId: string,
        dto: UpdateVariantDto,
    ): Promise<ProductVariantResponseDto> {
        this.logger.log(`Updating variant: ${variantId}`);

        const variant = await this.prisma.productVariant.findUnique({
            where: { id: variantId },
            include: {
                variableProduct: {
                    include: {
                        product: true,
                    },
                },
            },
        });

        if (!variant) {
            throw new NotFoundException('Variant not found');
        }

        if (variant.variableProduct.product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to update this variant');
        }

        // Reset to common info if requested
        if (dto.resetToCommonInfo) {
            await this.prisma.productVariant.update({
                where: { id: variantId },
                data: {
                    customHighlights: [],
                    customSpecifications: null,
                    customOverview: null,
                    customWhatInBox: null,
                    customFreeItems: null,
                    customWarrantyType: null,
                    customWarrantyPeriod: null,
                    customWarrantyUnit: null,
                    customWarrantyPolicy: null,
                    hasCustomInfo: false,
                },
            });
        } else {
            // Calculate volumetric weight if dimensions changed
            let volumetricWeight = variant.volumetricWeight;
            if (dto.packageLength || dto.packageWidth || dto.packageHeight) {
                const length = dto.packageLength || Number(variant.packageLength);
                const width = dto.packageWidth || Number(variant.packageWidth);
                const height = dto.packageHeight || Number(variant.packageHeight);
                volumetricWeight = new Decimal(((length * width * height) / 5000).toFixed(3));
            }

            // Calculate discount percentage if pricing changed
            let discountPercentage = variant.discountPercentage;
            const newPrice = dto.price || Number(variant.price);
            // hasOfferPrice=false clears offer; undefined = unchanged
            const effectiveHasOffer = dto.hasOfferPrice !== undefined ? dto.hasOfferPrice : !!variant.offerPrice;
            const newOfferPrice = effectiveHasOffer
                ? (dto.offerPrice !== undefined ? dto.offerPrice : Number(variant.offerPrice) || null)
                : null;

            if (newOfferPrice) {
                discountPercentage = Math.round(((newPrice - newOfferPrice) / newPrice) * 100);
                if (discountPercentage < 5 || discountPercentage > 80) {
                    throw new BadRequestException(
                        discountPercentage < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                    );
                }
            } else {
                discountPercentage = null;
            }

            // Determine status
            const stock = dto.stock !== undefined ? dto.stock : variant.stock;
            const isEnabled = dto.isEnabled !== undefined ? dto.isEnabled : variant.isEnabled;
            let status = variant.status;

            if (!isEnabled) {
                status = ProductVariantStatus.DISABLED;
            } else if (stock === 0) {
                status = ProductVariantStatus.OUT_OF_STOCK;
            } else {
                status = ProductVariantStatus.ACTIVE;
            }

            // Validate offer dates when both are supplied in this request
            if (dto.hasOfferPrice !== false && dto.offerValidFrom && dto.offerValidTo) {
                validateOfferDates(dto.offerValidFrom, dto.offerValidTo);
            }

            // Determine if variant has custom info
            const hasCustomInfo = !!(
                dto.customHighlights?.length ||
                dto.customSpecifications ||
                dto.customOverview ||
                dto.customWhatInBox ||
                dto.customFreeItems ||
                dto.customWarrantyType ||
                (variant.customHighlights.length && dto.customHighlights === undefined) ||
                (variant.customSpecifications && dto.customSpecifications === undefined)
            );

            await this.prisma.productVariant.update({
                where: { id: variantId },
                data: {
                    ...(dto.isEnabled !== undefined && { isEnabled: dto.isEnabled }),
                    ...(dto.price !== undefined && { price: new Decimal(dto.price) }),
                    // Offer price — clear all fields when hasOfferPrice=false
                    ...(dto.hasOfferPrice === false && {
                        offerPrice: null,
                        offerValidFrom: null,
                        offerValidTo: null,
                    }),
                    ...(dto.hasOfferPrice !== false && dto.offerPrice !== undefined && {
                        offerPrice: newOfferPrice ? new Decimal(newOfferPrice) : null,
                    }),
                    ...(dto.hasOfferPrice !== false && dto.offerValidFrom !== undefined && {
                        offerValidFrom: dto.offerValidFrom ? new Date(dto.offerValidFrom) : null,
                    }),
                    ...(dto.hasOfferPrice !== false && dto.offerValidTo !== undefined && {
                        offerValidTo: dto.offerValidTo ? new Date(dto.offerValidTo) : null,
                    }),
                    ...(dto.stock !== undefined && { stock: dto.stock }),
                    // Purchase limit — clear when hasPurchaseLimit=false
                    ...(dto.hasPurchaseLimit === false && { purchaseLimit: null }),
                    ...(dto.hasPurchaseLimit !== false && dto.purchaseLimit !== undefined && { purchaseLimit: dto.purchaseLimit || null }),
                    // Seller SKU — clear when hasSellerSku=false
                    ...(dto.hasSellerSku === false && { sellerSku: null }),
                    ...(dto.hasSellerSku !== false && dto.sellerSku !== undefined && { sellerSku: dto.sellerSku || null }),
                    ...(dto.packageWeight !== undefined && { packageWeight: new Decimal(dto.packageWeight) }),
                    ...(dto.packageLength !== undefined && { packageLength: new Decimal(dto.packageLength) }),
                    ...(dto.packageWidth !== undefined && { packageWidth: new Decimal(dto.packageWidth) }),
                    ...(dto.packageHeight !== undefined && { packageHeight: new Decimal(dto.packageHeight) }),
                    volumetricWeight,
                    discountPercentage,
                    ...(dto.customHighlights !== undefined && { customHighlights: dto.customHighlights }),
                    ...(dto.customSpecifications !== undefined && { customSpecifications: dto.customSpecifications as any }),
                    ...(dto.customOverview !== undefined && { customOverview: dto.customOverview }),
                    ...(dto.customWhatInBox !== undefined && { customWhatInBox: dto.customWhatInBox as any }),
                    ...(dto.customFreeItems !== undefined && { customFreeItems: dto.customFreeItems as any }),
                    ...(dto.customWarrantyType !== undefined && { customWarrantyType: dto.customWarrantyType }),
                    ...(dto.customWarrantyPeriod !== undefined && { customWarrantyPeriod: dto.customWarrantyPeriod }),
                    ...(dto.customWarrantyUnit !== undefined && { customWarrantyUnit: dto.customWarrantyUnit }),
                    ...(dto.customWarrantyPolicy !== undefined && { customWarrantyPolicy: dto.customWarrantyPolicy }),
                    hasCustomInfo,
                    status,
                },
            });
        }

        return this.getVariantById(variantId);
    }

    /**
     * Bulk edit variants
     */
    async bulkEditVariants(
        productId: string,
        sellerId: string,
        dto: BulkEditVariantsDto,
    ): Promise<BulkEditResultDto> {
        this.logger.log(`Bulk editing variants for product: ${productId}`);

        const product = await this.prisma.product.findFirst({
            where: {
                OR: [
                    { productId },
                    { id: productId },
                ],
            },
            include: {
                variableProduct: {
                    include: { variants: true },
                },
            },
        });

        if (!product) {
            throw new NotFoundException('Product not found');
        }

        if (product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to edit this product');
        }

        // Get variants to update
        let variantsToUpdate = product.variableProduct!.variants;
        if (dto.variantIds && dto.variantIds.length > 0) {
            variantsToUpdate = variantsToUpdate.filter((v) => dto.variantIds!.includes(v.id));
        }

        const errors: { variantId: string; variantName: string; error: string }[] = [];
        let updatedCount = 0;

        for (const variant of variantsToUpdate) {
            try {
                // Reset to defaults if requested
                if (dto.resetToDefaults) {
                    const defaults = product.variableProduct!;
                    await this.prisma.productVariant.update({
                        where: { id: variant.id },
                        data: {
                            price: defaults.defaultPrice || variant.price,
                            offerPrice: defaults.defaultOfferPrice,
                            offerValidFrom: defaults.defaultOfferValidFrom,
                            offerValidTo: defaults.defaultOfferValidTo,
                            stock: defaults.defaultStock,
                            purchaseLimit: defaults.defaultPurchaseLimit,
                            sellerSku: (defaults as any).defaultSellerSku || null,
                            packageWeight: defaults.defaultPackageWeight || variant.packageWeight,
                            packageLength: defaults.defaultPackageLength || variant.packageLength,
                            packageWidth: defaults.defaultPackageWidth || variant.packageWidth,
                            packageHeight: defaults.defaultPackageHeight || variant.packageHeight,
                        },
                    });
                } else {
                    // Apply bulk updates
                    const updateData: any = {};

                    if (dto.price !== undefined) updateData.price = new Decimal(dto.price);
                    // Offer price — clear all fields when hasOfferPrice=false
                    if (dto.hasOfferPrice === false) {
                        updateData.offerPrice = null;
                        updateData.offerValidFrom = null;
                        updateData.offerValidTo = null;
                    } else if (dto.hasOfferPrice === true || dto.offerPrice !== undefined) {
                        if (dto.offerPrice !== undefined) updateData.offerPrice = dto.offerPrice ? new Decimal(dto.offerPrice) : null;
                        if (dto.offerValidFrom !== undefined) updateData.offerValidFrom = dto.offerValidFrom ? new Date(dto.offerValidFrom) : null;
                        if (dto.offerValidTo !== undefined) updateData.offerValidTo = dto.offerValidTo ? new Date(dto.offerValidTo) : null;
                    }
                    if (dto.stock !== undefined) updateData.stock = dto.stock;
                    // Purchase limit — clear when hasPurchaseLimit=false
                    if (dto.hasPurchaseLimit === false) {
                        updateData.purchaseLimit = null;
                    } else if (dto.purchaseLimit !== undefined) {
                        updateData.purchaseLimit = dto.purchaseLimit || null;
                    }
                    if (dto.packageWeight !== undefined) updateData.packageWeight = new Decimal(dto.packageWeight);
                    if (dto.packageLength !== undefined) updateData.packageLength = new Decimal(dto.packageLength);
                    if (dto.packageWidth !== undefined) updateData.packageWidth = new Decimal(dto.packageWidth);
                    if (dto.packageHeight !== undefined) updateData.packageHeight = new Decimal(dto.packageHeight);

                    // Calculate volumetric weight
                    if (dto.packageLength && dto.packageWidth && dto.packageHeight) {
                        updateData.volumetricWeight = new Decimal(
                            ((dto.packageLength * dto.packageWidth * dto.packageHeight) / 5000).toFixed(3),
                        );
                    }

                    // Calculate discount percentage
                    if (dto.price && dto.offerPrice) {
                        const pct = Math.round(((dto.price - dto.offerPrice) / dto.price) * 100);
                        if (pct < 5 || pct > 80) {
                            throw new BadRequestException(
                                pct < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                            );
                        }
                        updateData.discountPercentage = pct;
                    }

                    // Update status based on stock
                    if (dto.stock !== undefined) {
                        updateData.status = dto.stock > 0 ? ProductVariantStatus.ACTIVE : ProductVariantStatus.OUT_OF_STOCK;
                    }

                    if (Object.keys(updateData).length > 0) {
                        await this.prisma.productVariant.update({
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

        return new BulkEditResultDto({
            success: errors.length === 0,
            updatedCount,
            failedCount: errors.length,
            errors,
        });
    }

    /**
     * Get product by ID
     */
    async getProduct(
        productId: string,
        sellerId?: string,
    ): Promise<VariableProductResponseDto> {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [
                    { productId },
                    { id: productId },
                ],
            },
        });

        if (!product) {
            throw new NotFoundException('Product not found');
        }

        return this.getProductById(product.id, sellerId);
    }

    /**
     * Get product by internal ID
     */
    private async getProductById(
        id: string,
        sellerId?: string,
    ): Promise<VariableProductResponseDto> {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: {
                variableProduct: {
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
                seller: {
                    include: { store: true },
                },
                categoryLevel3: true,
                brand: true,
                importCountry: true,
            },
        });

        if (!product) {
            throw new NotFoundException('Product not found');
        }

        if (sellerId && product.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to view this product');
        }

        return this.mapToProductResponse(product);
    }

    /**
     * Get variant by ID
     */
    private async getVariantById(variantId: string): Promise<ProductVariantResponseDto> {
        const variant = await this.prisma.productVariant.findUnique({
            where: { id: variantId },
            include: {
                level1Option: true,
                level2Option: true,
                level3Option: true,
            },
        });

        if (!variant) {
            throw new NotFoundException('Variant not found');
        }

        return this.mapToVariantResponse(variant);
    }

    /**
     * List products with filters
     */
    async listProducts(
        sellerId: string,
        query: VariableProductQueryDto,
    ): Promise<PaginatedVariableProductResponseDto> {
        const {
            status,
            search,
            categoryId,
            brandId,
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
            productType: ProductType.VARIABLE,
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
                variableProduct: {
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
                        variants: true,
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

        const data = await Promise.all(products.map((product) => this.mapToListItemResponse(product)));

        return new PaginatedVariableProductResponseDto(data, total, page, limit);
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    /**
     * Validate variant configuration
     */
    private validateVariantConfiguration(dto: CreateVariableProductDto) {
        // Check variant levels
        if (!dto.variantLevels || dto.variantLevels.length === 0) {
            throw new BadRequestException('At least one variant level is required');
        }

        if (dto.variantLevels.length > 3) {
            throw new BadRequestException('Maximum 3 variant levels allowed');
        }

        // Check that only one level has images
        const imageLevels = dto.variantLevels.filter((l) => l.hasImages);
        if (imageLevels.length > 1) {
            throw new BadRequestException('Only one variant level can have images');
        }

        // Check each level has at least 2 options
        for (const level of dto.variantLevels) {
            if (!level.options || level.options.length < 2) {
                throw new BadRequestException(`Variant level "${level.name}" must have at least 2 options`);
            }
        }

        // Calculate expected number of variants
        const expectedVariants = dto.variantLevels.reduce((acc, level) => acc * level.options.length, 1);

        if (expectedVariants > this.MAX_VARIANTS) {
            throw new BadRequestException(
                `Too many variant combinations (${expectedVariants}). Maximum allowed is ${this.MAX_VARIANTS}`,
            );
        }

        // Check variants provided
        if (!dto.variants || dto.variants.length === 0) {
            throw new BadRequestException('At least one variant configuration is required');
        }
    }

    /**
     * Validate seller
     */
    private async validateSeller(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { store: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (!seller.isRegistrationComplete) {
            throw new BadRequestException('Please complete seller registration before creating products');
        }

        if (!seller.store) {
            throw new BadRequestException('Store not found. Please contact support.');
        }

        return seller;
    }

    /**
     * Validate category
     */
    private async validateCategory(categoryId: string) {
        const category = await this.prisma.category.findUnique({
            where: { id: categoryId },
        });

        if (!category) {
            throw new BadRequestException('Category not found');
        }

        if (!category.isActive) {
            throw new BadRequestException('Category is not active');
        }

        if (category.level !== 3) {
            throw new BadRequestException('Category must be a Level 3 (leaf) category');
        }

        return category;
    }

    /**
     * Validate brand
     */
    private async validateBrand(brandId: string) {
        const brand = await this.prisma.brand.findUnique({
            where: { id: brandId },
        });

        if (!brand) {
            throw new BadRequestException('Brand not found');
        }

        if (!brand.isActive) {
            throw new BadRequestException('Brand is not active');
        }

        return brand;
    }

    /**
     * Validate media files
     */
    private async validateMediaFiles(sellerId: string, ids: string[]) {
        const files = await this.prisma.mediaFile.findMany({
            where: { id: { in: ids } },
        });

        if (files.length !== ids.length) {
            throw new BadRequestException('Some media files not found');
        }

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

    /**
     * Validate video file
     */
    private async validateVideoFile(sellerId: string, videoId: string) {
        const file = await this.prisma.mediaFile.findUnique({
            where: { id: videoId },
        });

        if (!file) {
            throw new BadRequestException('Video file not found');
        }

        if (file.sellerId !== sellerId) {
            throw new ForbiddenException(`Video file ${file.id} does not belong to you`);
        }

        if (file.fileType !== 'VIDEO') {
            throw new BadRequestException(`Media file ${file.id} is not a video`);
        }

        if (file.processingStatus !== 'COMPLETED') {
            throw new BadRequestException(`Video file ${file.id} is still processing`);
        }

        return file;
    }

    /**
     * Validate country
     */
    private async validateCountry(countryId: string) {
        const country = await this.prisma.country.findUnique({
            where: { id: countryId },
        });

        if (!country) {
            throw new BadRequestException('Import country not found');
        }

        if (!country.isActive) {
            throw new BadRequestException('Import country is not active');
        }

        return country;
    }

    /**
     * Map product to response DTO
     */
    private async mapToProductResponse(product: any): Promise<VariableProductResponseDto> {
        const variableProduct = product.variableProduct;
        const variants = variableProduct?.variants || [];

        // Calculate statistics
        const enabledVariants = variants.filter((v: any) => v.isEnabled);
        const totalStock = variants.reduce((sum: number, v: any) => sum + v.stock, 0);
        const prices = variants.map((v: any) => Number(v.price));
        const priceRange = prices.length > 0
            ? { min: Math.min(...prices), max: Math.max(...prices) }
            : null;

        return new VariableProductResponseDto({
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
            changeTitleWithVariant: variableProduct?.changeTitleWithVariant || false,
            imageBearingLevelId: variableProduct?.imageBearingLevelId,
            defaultPrice: variableProduct?.defaultPrice ? Number(variableProduct.defaultPrice) : null,
            defaultOfferPrice: variableProduct?.defaultOfferPrice ? Number(variableProduct.defaultOfferPrice) : null,
            defaultOfferValidFrom: variableProduct?.defaultOfferValidFrom,
            defaultOfferValidTo: variableProduct?.defaultOfferValidTo,
            defaultStock: variableProduct?.defaultStock || 0,
            defaultPurchaseLimit: variableProduct?.defaultPurchaseLimit,
            defaultPackageWeight: variableProduct?.defaultPackageWeight
                ? Number(variableProduct.defaultPackageWeight) : null,
            defaultPackageLength: variableProduct?.defaultPackageLength
                ? Number(variableProduct.defaultPackageLength) : null,
            defaultPackageWidth: variableProduct?.defaultPackageWidth
                ? Number(variableProduct.defaultPackageWidth) : null,
            defaultPackageHeight: variableProduct?.defaultPackageHeight
                ? Number(variableProduct.defaultPackageHeight) : null,
            images: await Promise.all(
                (product.images || []).map(async (img: any) =>
                    new VariantOptionImageResponseDto({
                        id: img.id,
                        mediaFileId: img.mediaFileId,
                        mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(img.mediaFile)) || '',
                        sortOrder: img.sortOrder,
                        isPrimary: img.isPrimary,
                    }),
                ),
            ),
            variantLevels: await Promise.all(
                (variableProduct?.variantLevels || []).map(async (level: any) =>
                    new VariantLevelResponseDto({
                        id: level.id,
                        name: level.name,
                        sortOrder: level.sortOrder,
                        hasImages: level.hasImages,
                        options: await Promise.all(
                            level.options.map(async (opt: any) =>
                                new VariantOptionResponseDto({
                                    id: opt.id,
                                    name: opt.name,
                                    sortOrder: opt.sortOrder,
                                    images: await Promise.all(
                                        opt.images.map(async (img: any) =>
                                            new VariantOptionImageResponseDto({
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
            enabledVariants: enabledVariants.length,
            totalStock,
            priceRange,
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
                      (spec: any) => new SpecificationResponseDto({ name: spec.name, value: spec.value }),
                  )
                : [],
            overview: product.overview,
            whatInBox: product.whatInBox
                ? (product.whatInBox as any[]).map(
                      (item: any) => new BoxItemResponseDto({ name: item.name, quantity: item.quantity }),
                  )
                : null,
            freeItems: product.freeItems
                ? (product.freeItems as any[]).map(
                      (item: any) => new BoxItemResponseDto({ name: item.name, quantity: item.quantity }),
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
            metaTitle: product.metaTitle,
            metaDescription: product.metaDescription,
            searchKeywords: product.searchKeywords,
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

    /**
     * Map variant to response DTO
     */
    private mapToVariantResponse(variant: any): ProductVariantResponseDto {
        return new ProductVariantResponseDto({
            id: variant.id,
            variantName: variant.variantName,
            variantSlug: variant.variantSlug,
            customTitle: variant.customTitle,
            level1OptionId: variant.level1OptionId,
            level1OptionName: variant.level1Option?.name || null,
            level2OptionId: variant.level2OptionId,
            level2OptionName: variant.level2Option?.name || null,
            level3OptionId: variant.level3OptionId,
            level3OptionName: variant.level3Option?.name || null,
            price: Number(variant.price),
            offerPrice: variant.offerPrice ? Number(variant.offerPrice) : null,
            offerValidFrom: variant.offerValidFrom,
            offerValidTo: variant.offerValidTo,
            discountPercentage: variant.discountPercentage,
            stock: variant.stock,
            lowStockThreshold: variant.lowStockThreshold,
            purchaseLimit: variant.purchaseLimit,
            sellerSku: variant.sellerSku,
            packageWeight: Number(variant.packageWeight),
            packageLength: Number(variant.packageLength),
            packageWidth: Number(variant.packageWidth),
            packageHeight: Number(variant.packageHeight),
            volumetricWeight: variant.volumetricWeight ? Number(variant.volumetricWeight) : null,
            hasCustomInfo: variant.hasCustomInfo,
            customHighlights: variant.customHighlights,
            customSpecifications: variant.customSpecifications
                ? (variant.customSpecifications as any[]).map(
                      (spec: any) => new SpecificationResponseDto({ name: spec.name, value: spec.value }),
                  )
                : null,
            customOverview: variant.customOverview,
            customWhatInBox: variant.customWhatInBox
                ? (variant.customWhatInBox as any[]).map(
                      (item: any) => new BoxItemResponseDto({ name: item.name, quantity: item.quantity }),
                  )
                : null,
            customFreeItems: variant.customFreeItems
                ? (variant.customFreeItems as any[]).map(
                      (item: any) => new BoxItemResponseDto({ name: item.name, quantity: item.quantity }),
                  )
                : null,
            customWarrantyType: variant.customWarrantyType,
            customWarrantyPeriod: variant.customWarrantyPeriod,
            customWarrantyUnit: variant.customWarrantyUnit,
            customWarrantyPolicy: variant.customWarrantyPolicy,
            isEnabled: variant.isEnabled,
            status: variant.status,
            createdAt: variant.createdAt,
            updatedAt: variant.updatedAt,
        });
    }

    /**
     * Map product to list item response
     */
    private async mapToListItemResponse(product: any): Promise<VariableProductListItemResponseDto> {
        const variableProduct = product.variableProduct;
        const variants = variableProduct?.variants || [];

        // Get primary image — prefer variant option image, fall back to product-level image
        let primaryImage = null;
        if (variableProduct?.variantLevels?.[0]?.options?.[0]?.images?.[0]) {
            const img = variableProduct.variantLevels[0].options[0].images[0];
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

        // Calculate statistics
        const enabledVariants = variants.filter((v: any) => v.isEnabled);
        const totalStock = variants.reduce((sum: number, v: any) => sum + v.stock, 0);
        const prices = variants.map((v: any) => Number(v.price));
        const priceRange = prices.length > 0
            ? { min: Math.min(...prices), max: Math.max(...prices) }
            : null;

        return new VariableProductListItemResponseDto({
            id: product.id,
            productId: product.productId,
            title: product.title,
            slug: product.slug,
            status: product.status,
            availability: product.availability,
            primaryImage,
            categoryName: product.categoryLevel3?.name || '',
            brandName: product.brand?.name || product.brandName,
            priceRange,
            totalVariants: variants.length,
            enabledVariants: enabledVariants.length,
            totalStock,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
        });
    }
}
