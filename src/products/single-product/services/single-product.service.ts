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
import { CART_VALIDATION_QUEUE } from '../../../cart/processors/cart-validation.processor';
import { ProductIdGeneratorService } from './product-id-generator.service';
import { MediaCenterService } from '../../../media-center/services/media-center.service';
import {
    CreateSingleProductDto,
    CreateSingleProductDraftDto,
    UpdateSingleProductDto,
    ProductQueryDto,
    SingleProductResponseDto,
    ProductListItemResponseDto,
    PaginatedProductResponseDto,
    BoxItemResponseDto,
    SpecificationResponseDto,
    ProductImageResponseDto,
} from '../dto';
import {
    ProductStatus,
    ProductType,
    WarrantyType,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { validateOfferDates } from '../../shared/offer-date.util';

/**
 * Single Product Service
 * Handles all business logic for single product type
 *
 * Product Lifecycle:
 * 1. createProduct - Seller creates product (DRAFT status)
 * 2. submitProduct - Seller submits for review (PENDING status)
 * 3. Admin reviews - Approves (APPROVED) or Rejects (REJECTED)
 * 4. updateProduct - Seller can update (depends on status)
 * 5. deleteProduct - Soft delete (DELETED status)
 */
@Injectable()
export class SingleProductService {
    private readonly logger = new Logger(SingleProductService.name);

    constructor(
        private prisma: PrismaService,
        private productIdGenerator: ProductIdGeneratorService,
        private mediaCenterService: MediaCenterService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    /**
     * Create a new single product (Save as Draft OR Publish for Review)
     *
     * Supports combined image sources:
     * - Direct Upload: Pass files array - images will be uploaded to media center first
     * - Media Center: Pass imageIds in dto - use existing media center images
     * - Both: Can use files AND imageIds together (e.g., some from gallery, some from media center)
     *
     * @param sellerId - The seller account ID
     * @param dto - Product data (validated based on isDraft)
     * @param isDraft - If true, saves as DRAFT status; if false, saves as PENDING status
     * @param imageFiles - Optional uploaded image files (for direct upload)
     * @param videoFile - Optional video file (when videoType=UPLOAD)
     * @param sizeGuideImageFile - Optional size guide image file (when hasSizeGuide=true)
     * @returns Created product
     */
    async createProduct(
        sellerId: string,
        dto: CreateSingleProductDto | CreateSingleProductDraftDto,
        isDraft: boolean = true,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
        sizeGuideImageFile?: Express.Multer.File,
    ): Promise<SingleProductResponseDto> {
        this.logger.log(`Creating product for seller: ${sellerId}`);

        // Validate seller exists and registration is complete
        const seller = await this.validateSeller(sellerId);

        // Validate category
        await this.validateCategory(dto.categoryLevel3Id);

        // Validate brand (if provided or if publishing)
        let brandId: string | null = null;
        let isBrandPending = false;
        let pendingBrandName: string | null = null;

        if (dto.brandId) {
            await this.validateBrand(dto.brandId);
            brandId = dto.brandId;
        } else if (dto.pendingBrandName) {
            // New brand - will be created upon product approval
            isBrandPending = true;
            pendingBrandName = dto.pendingBrandName;
        } else {
            throw new BadRequestException('Either brandId or pendingBrandName must be provided');
        }

        // Handle images: can combine direct upload AND media center IDs
        let imageIds: string[] = [];

        // First, upload any direct files to media center
        if (imageFiles && imageFiles.length > 0) {
            this.logger.log(`Uploading ${imageFiles.length} images directly for product`);

            const uploadResults = await this.mediaCenterService.uploadFiles(
                sellerId,
                imageFiles,
                {
                    isPublic: true, // Product images should be public
                    tags: ['product-image'],
                },
            );

            if (uploadResults.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload ${uploadResults.failed.length} image(s): ${uploadResults.failed.map((f: any) => f.error).join(', ')}`,
                );
            }

            // Extract the internal IDs (CUIDs) from successful uploads
            const uploadedIds = uploadResults.successful.map((result: any) => result.file.id);
            imageIds.push(...uploadedIds);
            this.logger.log(`Successfully uploaded ${uploadedIds.length} images: ${uploadedIds.join(', ')}`);
        }

        // Then, add any media center IDs (already uploaded images - now using CUIDs)
        if (dto.imageIds && dto.imageIds.length > 0) {
            // Validate media files belong to seller (using CUID)
            await this.validateMediaFiles(sellerId, dto.imageIds);
            imageIds.push(...dto.imageIds);
            this.logger.log(`Added ${dto.imageIds.length} images from media center`);
        }

        // Validate we have at least one image (controller already checks, but double-check)
        if (imageIds.length === 0 && !isDraft) {
            throw new BadRequestException('At least one product image is required');
        }

        // Validate total image count
        if (imageIds.length > 8) {
            throw new BadRequestException(
                `Maximum 8 images allowed. You provided ${imageIds.length} images.`,
            );
        }

        this.logger.log(`Total images for product: ${imageIds.length}`);

        // Handle video (when videoType=UPLOAD): either file upload or media center ID
        let videoFileId: string | null = null;
        if (videoFile) {
            // Upload new video file
            this.logger.log('Uploading video file for product');

            const videoUploadResult = await this.mediaCenterService.uploadFiles(
                sellerId,
                [videoFile],
                {
                    isPublic: true,
                    tags: ['product-video'],
                },
            );

            if (videoUploadResult.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload video: ${videoUploadResult.failed[0].error}`,
                );
            }

            videoFileId = videoUploadResult.successful[0].file.id;
            this.logger.log(`Successfully uploaded video: ${videoFileId}`);
        } else if (dto.videoId) {
            // Use existing video from media center
            this.logger.log(`Using video from media center: ${dto.videoId}`);
            await this.validateVideoFile(sellerId, dto.videoId);
            videoFileId = dto.videoId;
        }

        // Handle size guide image upload (when hasSizeGuide=true)
        let sizeGuideImageId: string | null = null;
        if (sizeGuideImageFile) {
            this.logger.log('Uploading size guide image for product');

            const sizeGuideUploadResult = await this.mediaCenterService.uploadFiles(
                sellerId,
                [sizeGuideImageFile],
                {
                    isPublic: true,
                    tags: ['size-guide'],
                },
            );

            if (sizeGuideUploadResult.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload size guide image: ${sizeGuideUploadResult.failed[0].error}`,
                );
            }

            sizeGuideImageId = sizeGuideUploadResult.successful[0].file.id;
            this.logger.log(`Successfully uploaded size guide image: ${sizeGuideImageId}`);
        }

        // Validate import country if provided
        if (dto.importCountryId) {
            await this.validateCountry(dto.importCountryId);
        }

        // Validate pricing (only for publish, optional for draft)
        if (!isDraft) {
            this.validatePricing(dto);
        }

        // Generate product ID only when publishing (not for drafts)
        // Drafts will have null productId until they are published
        const productId = isDraft ? null : await this.productIdGenerator.generateProductId();
        const slug = this.productIdGenerator.generateSlug(dto.title, productId);
        const titleLower = dto.title.toLowerCase();

        // Calculate volumetric weight: (L × W × H) / 5000 (only if dimensions provided)
        const volumetricWeight =
            dto.packageLength && dto.packageWidth && dto.packageHeight
                ? (dto.packageLength * dto.packageWidth * dto.packageHeight) / 5000
                : null;

        // Calculate discount percentage (only if both prices provided)
        const discountPercentage =
            dto.offerPrice && dto.price
                ? Math.round(((dto.price - dto.offerPrice) / dto.price) * 100)
                : null;

        if (discountPercentage !== null && (discountPercentage < 5 || discountPercentage > 80)) {
            throw new BadRequestException(
                discountPercentage < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
            );
        }

        // Determine product status based on action
        const productStatus = isDraft ? ProductStatus.DRAFT : ProductStatus.PENDING;

        // Set submitted timestamp if publishing
        const submittedAt = !isDraft ? new Date() : null;

        // Create product and single product in transaction
        const result = await this.prisma.$transaction(async (tx) => {
            // Create base product
            const product = await tx.product.create({
                data: {
                    productId,
                    productType: ProductType.SINGLE,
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
                    videoFileId: videoFileId,
                    highlights: dto.highlights || [],
                    specifications: (dto.specifications as any) || null,
                    overview: dto.overview || '',
                    whatInBox: (dto.whatInBox as any) || null,
                    freeItems: (dto.freeItems as any) || null,
                    hasSizeGuide: dto.hasSizeGuide || false,
                    sizeGuideImageId: sizeGuideImageId,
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

            // Create single product specific data
            const singleProduct = await tx.singleProduct.create({
                data: {
                    productId: product.id,
                    price: new Decimal(dto.price || 0),
                    hasOfferPrice: dto.hasOfferPrice || false,
                    offerPrice:     dto.hasOfferPrice && dto.offerPrice     ? new Decimal(dto.offerPrice) : null,
                    offerValidFrom: dto.hasOfferPrice && dto.offerValidFrom ? new Date(dto.offerValidFrom) : null,
                    offerValidTo:   dto.hasOfferPrice && dto.offerValidTo   ? new Date(dto.offerValidTo)   : null,
                    stock: dto.stock || 0,
                    lowStockThreshold: 5, // Default low stock threshold
                    hasPurchaseLimit: dto.hasPurchaseLimit || false,
                    purchaseLimit: dto.purchaseLimit || null,
                    hasSellerSku: dto.hasSellerSku || false,
                    sellerSku: dto.sellerSku || null,
                    packageWeight: dto.packageWeight ? new Decimal(dto.packageWeight) : new Decimal(0),
                    packageLength: dto.packageLength ? new Decimal(dto.packageLength) : new Decimal(0),
                    packageWidth: dto.packageWidth ? new Decimal(dto.packageWidth) : new Decimal(0),
                    packageHeight: dto.packageHeight ? new Decimal(dto.packageHeight) : new Decimal(0),
                    volumetricWeight: volumetricWeight ? new Decimal(volumetricWeight.toFixed(3)) : null,
                    discountPercentage,
                },
            });

            // Create product images (use imageIds from either direct upload or media center)
            const productImages = await Promise.all(
                imageIds.map(async (mediaFileId, index) => {
                    return tx.productImage.create({
                        data: {
                            productId: product.id,
                            mediaFileId,
                            sortOrder: index,
                            isPrimary: index === 0, // First image is primary
                        },
                    });
                }),
            );

            // Update media files usage count (only if we have images)
            if (imageIds.length > 0) {
                await tx.mediaFile.updateMany({
                    where: {
                        id: { in: imageIds },
                    },
                    data: {
                        isUsedInProducts: true,
                        usageCount: { increment: 1 },
                    },
                });
            }

            // Update video file usage count
            if (videoFileId) {
                await tx.mediaFile.update({
                    where: { id: videoFileId },
                    data: {
                        isUsedInProducts: true,
                        usageCount: { increment: 1 },
                    },
                });
            }

            // Update size guide image usage count
            if (sizeGuideImageId) {
                await tx.mediaFile.update({
                    where: { id: sizeGuideImageId },
                    data: {
                        isUsedInProducts: true,
                        usageCount: { increment: 1 },
                    },
                });
            }

            return { product, singleProduct, productImages };
        });

        this.logger.log(`Product created with ID: ${result.product.productId}`);

        // Fetch complete product data for response
        return this.getProductById(result.product.id, sellerId);
    }

    /**
     * Update a product
     *
     * @param productId - Product ID (PRD-LK-EC-XXXXXXXX)
     * @param sellerId - The seller account ID
     * @param dto - Updated product data
     * @returns Updated product
     */
    async updateProduct(
        productId: string,
        sellerId: string,
        dto: UpdateSingleProductDto,
        isDraft: boolean = false,
        imageFiles?: Express.Multer.File[],
        videoFile?: Express.Multer.File,
        sizeGuideImageFile?: Express.Multer.File,
    ): Promise<SingleProductResponseDto> {
        this.logger.log(`Updating product: ${productId}`);

        // Upload any directly-submitted files to the media center first,
        // then merge their IDs into the DTO so the rest of the update logic is uniform.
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
            dto.imageIds = [...(dto.imageIds || []), ...uploadedIds];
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
            dto.videoId = videoUploadResult.successful[0].file.id;
            videoWasDirectlyUploaded = true;
        }

        // sizeGuideImageFile is handled below after we know the existing product
        // (we need the old sizeGuideImageId to clean up R2)

        // Get existing product
        const existingProduct = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
            include: {
                singleProduct: true,
                images: true,
            },
        });

        if (!existingProduct) {
            throw new NotFoundException('Product not found');
        }

        // Verify ownership
        if (existingProduct.sellerId !== sellerId) {
            throw new ForbiddenException('You do not have permission to update this product');
        }

        // Check if product can be updated based on status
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

        // Upload size guide image now that we have the existing product (need old ID for cleanup)
        let newSizeGuideImageId: string | null | undefined = undefined; // undefined = no change
        const oldSizeGuideImageId = existingProduct.sizeGuideImageId;
        if (sizeGuideImageFile) {
            const sgResult = await this.mediaCenterService.uploadFiles(sellerId, [sizeGuideImageFile], {
                isPublic: true,
                tags: ['size-guide'],
            });
            if (sgResult.failed.length > 0) {
                throw new BadRequestException(
                    `Failed to upload size guide image: ${sgResult.failed[0].error}`,
                );
            }
            newSizeGuideImageId = sgResult.successful[0].file.id;
        }
        const sizeGuideChanged =
            newSizeGuideImageId !== undefined && newSizeGuideImageId !== oldSizeGuideImageId;

        // Validate updated data if provided
        if (dto.categoryLevel3Id) {
            await this.validateCategory(dto.categoryLevel3Id);
        }

        if (dto.brandId) {
            await this.validateBrand(dto.brandId);
        }

        if (dto.imageIds) {
            await this.validateMediaFiles(sellerId, dto.imageIds);
        }

        // Pricing validation is only enforced when submitting for review
        if (!keepAsDraft && (dto.price || dto.offerPrice)) {
            this.validatePricing({
                ...existingProduct.singleProduct!,
                ...dto,
                price: dto.price || Number(existingProduct.singleProduct!.price),
            } as any);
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

        // Calculate volumetric weight if dimensions changed
        let volumetricWeight = existingProduct.singleProduct!.volumetricWeight;
        if (dto.packageLength || dto.packageWidth || dto.packageHeight) {
            const length = dto.packageLength || Number(existingProduct.singleProduct!.packageLength);
            const width = dto.packageWidth || Number(existingProduct.singleProduct!.packageWidth);
            const height = dto.packageHeight || Number(existingProduct.singleProduct!.packageHeight);
            volumetricWeight = new Decimal(((length * width * height) / 5000).toFixed(3));
        }

        // Calculate discount percentage if pricing changed
        let discountPercentage = existingProduct.singleProduct!.discountPercentage;
        const newPrice = dto.price || Number(existingProduct.singleProduct!.price);
        const newOfferPrice = dto.offerPrice !== undefined
            ? dto.offerPrice
            : existingProduct.singleProduct!.offerPrice
            ? Number(existingProduct.singleProduct!.offerPrice)
            : null;

        if (newOfferPrice) {
            discountPercentage = Math.round(((newPrice - newOfferPrice) / newPrice) * 100);
            if (discountPercentage < 5 || discountPercentage > 80) {
                throw new BadRequestException(
                    discountPercentage < 5 ? 'Offer price must be at least 5% lower' : 'Offer price cannot be over 80%',
                );
            }
        }

        // Update product in transaction
        // Snapshot media IDs so we can compare old vs new and clean up R2 after the transaction
        const oldImageIds = existingProduct.images.map((img) => img.mediaFileId);
        const oldVideoFileId = existingProduct.videoFileId;

        // Compute which images are genuinely added or removed (kept images are untouched)
        let removedImageIds: string[] = [];
        let addedImageIds: string[] = [];
        if (dto.imageIds) {
            const newSet = new Set(dto.imageIds);
            const oldSet = new Set(oldImageIds);
            removedImageIds = oldImageIds.filter((id) => !newSet.has(id));
            addedImageIds = dto.imageIds.filter((id) => !oldSet.has(id));
        }

        // Compute new video state — if nothing is provided the existing video is removed.
        // dto.videoId is already populated above when a video file was directly uploaded.
        let newVideoFileId: string | null = null;
        let newVideoType: string | null = null;
        let newVideoUrl: string | null = null;

        if (dto.videoId) {
            // Skip validation for freshly uploaded files — we already know they exist and belong to this seller.
            // Only validate when the seller is referencing an existing media-center file by ID.
            if (!videoWasDirectlyUploaded) {
                await this.validateVideoFile(sellerId, dto.videoId);
            }
            newVideoFileId = dto.videoId;
            newVideoType = 'UPLOAD';
        } else if (dto.videoUrl) {
            newVideoUrl = dto.videoUrl;
            newVideoType = dto.videoType || 'YOUTUBE';
        }
        // else: nothing provided → all fields stay null (removes existing video)

        const videoFileChanged = newVideoFileId !== oldVideoFileId;

        const result = await this.prisma.$transaction(async (tx) => {
            // Update base product
            const product = await tx.product.update({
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
                    ...(sizeGuideChanged && { sizeGuideImageId: newSizeGuideImageId }),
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

            // Update single product specific data
            const singleProduct = await tx.singleProduct.update({
                where: { productId: existingProduct.id },
                data: {
                    ...(dto.price && { price: new Decimal(dto.price) }),
                    ...(dto.hasOfferPrice !== undefined && { hasOfferPrice: dto.hasOfferPrice }),
                    // When hasOfferPrice is explicitly turned off, clear all offer fields atomically.
                    ...(dto.hasOfferPrice === false
                        ? { offerPrice: null, offerValidFrom: null, offerValidTo: null }
                        : {
                            ...(dto.offerPrice !== undefined && {
                                offerPrice: dto.offerPrice ? new Decimal(dto.offerPrice) : null,
                            }),
                            ...(dto.offerValidFrom !== undefined && {
                                offerValidFrom: dto.offerValidFrom ? new Date(dto.offerValidFrom) : null,
                            }),
                            ...(dto.offerValidTo !== undefined && {
                                offerValidTo: dto.offerValidTo ? new Date(dto.offerValidTo) : null,
                            }),
                        }
                    ),
                    ...(dto.stock !== undefined && { stock: dto.stock }),
                    ...(dto.hasPurchaseLimit !== undefined && { hasPurchaseLimit: dto.hasPurchaseLimit }),
                    ...(dto.purchaseLimit !== undefined && {
                        purchaseLimit: dto.purchaseLimit || null,
                    }),
                    ...(dto.hasSellerSku !== undefined && { hasSellerSku: dto.hasSellerSku }),
                    ...(dto.sellerSku !== undefined && { sellerSku: dto.sellerSku || null }),
                    ...(dto.packageWeight && { packageWeight: new Decimal(dto.packageWeight) }),
                    ...(dto.packageLength && { packageLength: new Decimal(dto.packageLength) }),
                    ...(dto.packageWidth && { packageWidth: new Decimal(dto.packageWidth) }),
                    ...(dto.packageHeight && { packageHeight: new Decimal(dto.packageHeight) }),
                    volumetricWeight,
                    discountPercentage,
                },
            });

            // Update product images
            let productImages = existingProduct.images;
            if (dto.imageIds) {
                await tx.productImage.deleteMany({ where: { productId: existingProduct.id } });

                // Only touch usageCount for images that are genuinely removed or added
                if (removedImageIds.length > 0) {
                    await tx.mediaFile.updateMany({
                        where: { id: { in: removedImageIds } },
                        data: { usageCount: { decrement: 1 } },
                    });
                }

                productImages = await Promise.all(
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

            // Update video file usage counts when the video changed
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

            // Update size guide image usage counts when it changed
            if (sizeGuideChanged) {
                if (oldSizeGuideImageId) {
                    await tx.mediaFile.update({
                        where: { id: oldSizeGuideImageId },
                        data: { usageCount: { decrement: 1 } },
                    });
                }
                if (newSizeGuideImageId) {
                    await tx.mediaFile.update({
                        where: { id: newSizeGuideImageId },
                        data: { isUsedInProducts: true, usageCount: { increment: 1 } },
                    });
                }
            }

            return { product, singleProduct, productImages };
        });

        this.logger.log(`Product updated: ${productId}`);

        // Delete removed images from R2 + DB (only those with usageCount now 0)
        if (removedImageIds.length > 0) {
            await this.mediaCenterService.deleteUnusedMediaFiles(removedImageIds);
        }

        // Delete replaced video from R2 + DB if no longer used anywhere
        if (videoFileChanged && oldVideoFileId) {
            await this.mediaCenterService.deleteUnusedMediaFiles([oldVideoFileId]);
        }

        // Delete replaced size guide image from R2 + DB if no longer used anywhere
        if (sizeGuideChanged && oldSizeGuideImageId) {
            await this.mediaCenterService.deleteUnusedMediaFiles([oldSizeGuideImageId]);
        }

        // Product went PENDING — soft-hide from buyer carts (only if it was previously APPROVED)
        if (existingProduct.status === ProductStatus.APPROVED) {
            await this.cartValidationQueue.add('product-unavailable', { productId: existingProduct.id });
        }

        // Fetch complete product data for response
        return this.getProductById(existingProduct.id, sellerId);
    }

    /**
     * Get product by ID (internal CUID)
     *
     * @param id - Internal product ID (CUID)
     * @param sellerId - Optional seller ID for ownership check
     * @returns Product details
     */
    private async getProductById(
        id: string,
        sellerId?: string,
    ): Promise<SingleProductResponseDto> {
        const product = await this.prisma.product.findUnique({
            where: { id },
            include: {
                singleProduct: true,
                images: {
                    include: {
                        mediaFile: true,
                    },
                    orderBy: {
                        sortOrder: 'asc',
                    },
                },
                videoFile: true,
                sizeGuideImage: true,
                seller: {
                    include: {
                        store: true,
                    },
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
     * Get product by product ID (PRD-LK-EC-XXXXXXXX)
     *
     * @param productId - Product ID
     * @param sellerId - Optional seller ID for ownership check
     * @returns Product details
     */
    async getProduct(
        productId: string,
        sellerId?: string,
    ): Promise<SingleProductResponseDto> {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ productId }, { id: productId }] },
        });

        if (!product) {
            throw new NotFoundException('Product not found');
        }

        return this.getProductById(product.id, sellerId);
    }

    /**
     * List products with filters and pagination
     *
     * @param sellerId - Seller ID (to filter seller's own products)
     * @param query - Query parameters
     * @returns Paginated product list
     */
    async listProducts(
        sellerId: string,
        query: ProductQueryDto,
    ): Promise<PaginatedProductResponseDto> {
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
            minPrice,
            maxPrice,
        } = query;

        // Build where clause
        const where: any = {
            sellerId,
            productType: ProductType.SINGLE,
        };

        if (status) {
            where.status = status;
        }

        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { titleLower: { contains: search.toLowerCase() } },
            ];
        }

        if (categoryId) {
            where.categoryLevel3Id = categoryId;
        }

        if (brandId) {
            where.brandId = brandId;
        }

        if (availability !== undefined) {
            where.availability = availability;
        }

        if (startDate || endDate) {
            where.createdAt = {};
            if (startDate) {
                where.createdAt.gte = new Date(startDate);
            }
            if (endDate) {
                where.createdAt.lte = new Date(endDate);
            }
        }

        // Get total count
        const total = await this.prisma.product.count({ where });

        // Get paginated products
        const products = await this.prisma.product.findMany({
            where,
            include: {
                singleProduct: true,
                images: {
                    where: { isPrimary: true },
                    include: {
                        mediaFile: true,
                    },
                },
                categoryLevel3: true,
                brand: true,
            },
            orderBy: {
                [sortBy]: sortOrder,
            },
            skip: (page - 1) * limit,
            take: limit,
        });

        // Filter by price if specified (after fetching since price is in singleProduct)
        let filteredProducts = products;
        if (minPrice !== undefined || maxPrice !== undefined) {
            filteredProducts = products.filter((product) => {
                const price = Number(product.singleProduct!.price);
                if (minPrice !== undefined && price < minPrice) return false;
                if (maxPrice !== undefined && price > maxPrice) return false;
                return true;
            });
        }

        // Map to list item response
        const data = await Promise.all(filteredProducts.map((product) => this.mapToListItemResponse(product)));

        return new PaginatedProductResponseDto(data, total, page, limit);
    }

    // ============================================
    // HELPER METHODS
    // ============================================

    /**
     * Validate seller exists and registration is complete
     */
    private async validateSeller(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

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

    /**
     * Validate category exists and is a leaf node (Level 3)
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
     * Validate brand exists and is active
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
     * Validate media files belong to seller and are images
     * @param sellerId - Seller ID
     * @param ids - Array of MediaFile internal IDs (CUIDs)
     */
    private async validateMediaFiles(sellerId: string, ids: string[]) {
        const files = await this.prisma.mediaFile.findMany({
            where: {
                id: { in: ids },
            },
        });

        if (files.length !== ids.length) {
            throw new BadRequestException('Some media files not found');
        }

        for (const file of files) {
            if (file.sellerId !== sellerId) {
                throw new ForbiddenException(
                    `Media file ${file.id} does not belong to you`,
                );
            }

            if (file.fileType !== 'IMAGE') {
                throw new BadRequestException(
                    `Media file ${file.id} is not an image`,
                );
            }

            if (file.processingStatus !== 'COMPLETED') {
                throw new BadRequestException(
                    `Media file ${file.id} is still processing`,
                );
            }
        }

        return files;
    }

    /**
     * Validate video file belongs to seller and is a video
     * @param sellerId - Seller ID
     * @param videoId - MediaFile internal ID (CUID)
     */
    private async validateVideoFile(sellerId: string, videoId: string) {
        const file = await this.prisma.mediaFile.findUnique({
            where: { id: videoId },
        });

        if (!file) {
            throw new BadRequestException('Video file not found');
        }

        if (file.sellerId !== sellerId) {
            throw new ForbiddenException(
                `Video file ${file.id} does not belong to you`,
            );
        }

        if (file.fileType !== 'VIDEO') {
            throw new BadRequestException(
                `Media file ${file.id} is not a video`,
            );
        }

        if (file.processingStatus !== 'COMPLETED') {
            throw new BadRequestException(
                `Video file ${file.id} is still processing`,
            );
        }

        return file;
    }

    /**
     * Validate country exists (from master data)
     * @param countryId - Country internal ID (CUID)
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
     * Validate pricing logic
     */
    private validatePricing(dto: any) {
        if (dto.offerPrice && dto.price) {
            if (dto.offerPrice >= dto.price) {
                throw new BadRequestException('Offer price must be less than regular price');
            }
        }

        if (dto.offerPrice && (!dto.offerValidFrom || !dto.offerValidTo)) {
            throw new BadRequestException(
                'Offer valid dates are required when offer price is set',
            );
        }

        validateOfferDates(dto.offerValidFrom, dto.offerValidTo);
    }

    /**
     * Map product to detailed response DTO
     */
    private async mapToProductResponse(product: any): Promise<SingleProductResponseDto> {
        return new SingleProductResponseDto({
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
                        new ProductImageResponseDto({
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
                          new SpecificationResponseDto({
                              name: spec.name,
                              value: spec.value,
                          }),
                  )
                : [],
            overview: product.overview,
            whatInBox: product.whatInBox
                ? (product.whatInBox as any[]).map(
                      (item: any) =>
                          new BoxItemResponseDto({
                              name: item.name,
                              quantity: item.quantity,
                          }),
                  )
                : null,
            freeItems: product.freeItems
                ? (product.freeItems as any[]).map(
                      (item: any) =>
                          new BoxItemResponseDto({
                              name: item.name,
                              quantity: item.quantity,
                          }),
                  )
                : null,
            price: Number(product.singleProduct.price),
            hasOfferPrice: product.singleProduct.hasOfferPrice,
            offerPrice: product.singleProduct.offerPrice
                ? Number(product.singleProduct.offerPrice)
                : null,
            offerValidFrom: product.singleProduct.offerValidFrom,
            offerValidTo: product.singleProduct.offerValidTo,
            discountPercentage: product.singleProduct.discountPercentage,
            stock: product.singleProduct.stock,
            lowStockThreshold: product.singleProduct.lowStockThreshold,
            hasPurchaseLimit: product.singleProduct.hasPurchaseLimit,
            purchaseLimit: product.singleProduct.purchaseLimit,
            hasSellerSku: product.singleProduct.hasSellerSku,
            sellerSku: product.singleProduct.sellerSku,
            packageWeight: Number(product.singleProduct.packageWeight),
            packageLength: Number(product.singleProduct.packageLength),
            packageWidth: Number(product.singleProduct.packageWidth),
            packageHeight: Number(product.singleProduct.packageHeight),
            volumetricWeight: product.singleProduct.volumetricWeight
                ? Number(product.singleProduct.volumetricWeight)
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
     * Map product to list item response DTO
     */
    private async mapToListItemResponse(product: any): Promise<ProductListItemResponseDto> {
        const primaryImage = product.images.find((img: any) => img.isPrimary);

        return new ProductListItemResponseDto({
            id: product.id,
            productId: product.productId,
            title: product.title,
            slug: product.slug,
            status: product.status,
            availability: product.availability,
            primaryImage: primaryImage
                ? {
                      mediaFileId: primaryImage.mediaFileId,
                      mediaFileUrl: (await this.mediaCenterService.resolveMediaFileUrl(primaryImage.mediaFile)) || '',
                  }
                : null,
            categoryName: product.categoryLevel3?.name || '',
            brandName: product.brand?.name || product.brandName,
            price: Number(product.singleProduct.price),
            offerPrice: product.singleProduct.offerPrice
                ? Number(product.singleProduct.offerPrice)
                : null,
            discountPercentage: product.singleProduct.discountPercentage,
            stock: product.singleProduct.stock,
            createdAt: product.createdAt,
            updatedAt: product.updatedAt,
            publishedAt: product.publishedAt,
        });
    }
}