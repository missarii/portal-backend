import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
    UseInterceptors,
    UploadedFiles,
    BadRequestException,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { WholesaleVariableProductService } from './services/wholesale-variable-product.service';
import {
    CreateWholesaleVariableProductDto,
    CreateWholesaleVariableProductDraftDto,
    UpdateWholesaleVariableProductDto,
    UpdateWholesaleVariantDto,
    BulkUpdateWholesaleVariantsDto,
    WholesaleVariableProductQueryDto,
    WholesaleVariableProductResponseDto,
    PaginatedWholesaleVariableProductResponseDto,
    WholesaleProductVariantResponseDto,
    WholesaleBulkEditResultDto,
} from './dto';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

/**
 * Wholesale Variable Product Controller
 *
 * Base Path: /partners/ecommerce/products/wholesale-variable
 * All endpoints require seller authentication.
 *
 * Key Differences vs Variable Product:
 *  - NO price / offerPrice per variant
 *  - Pricing is at product level: discountType + priceTiers (same 6 types as Wholesale Single)
 *  - Per-variant: availability, stock, hasSellerSku, sellerSku, packageWeight/dims only
 *  - NO changeTitleWithVariant toggle
 *  - NO per-variant content overrides (highlights, specs, overview, etc.)
 */
@Controller('partners/ecommerce/products/wholesale-variable')
@UseGuards(SellerJwtAuthGuard)
export class WholesaleVariableProductController {
    constructor(
        private readonly wholesaleVariableProductService: WholesaleVariableProductService,
    ) {}

    /**
     * Create a new wholesale variable product (Save as Draft OR Submit for Review)
     *
     * POST /partners/ecommerce/products/wholesale-variable?action=draft  (default)
     * POST /partners/ecommerce/products/wholesale-variable?action=publish
     *
     * Content-Type: multipart/form-data
     *
     * File Fields:
     *   images            — product-level images (when no level has hasImages=true, max 8)
     *   video             — product-level video file (when videoType=UPLOAD, max 100MB)
     *   sizeGuideImage    — size guide image (when hasSizeGuide=true, max 10MB)
     *   optionImage_{idx} — images for the option at index idx (image-bearing level only)
     *   optionVideo_{idx} — video for the option at index idx (image-bearing level only)
     *
     * JSON Form Fields (sent as strings, parsed server-side):
     *   discountType  — WholesaleDiscountType enum value
     *   priceTiers    — JSON array of tier objects (structure depends on discountType)
     *   variantLevels — JSON array of level objects
     *   variants      — JSON array of per-variant config objects
     *   specifications, whatInBox, freeItems — JSON arrays
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @UseInterceptors(
        AnyFilesInterceptor({
            fileFilter: (
                _req: any,
                file: Express.Multer.File,
                callback: (error: Error | null, acceptFile: boolean) => void,
            ) => {
                if (
                    file.fieldname === 'images' ||
                    file.fieldname === 'sizeGuideImage' ||
                    file.fieldname.startsWith('optionImage_')
                ) {
                    if (!file.mimetype.startsWith('image/')) {
                        return callback(
                            new BadRequestException(
                                `Only image files are allowed for ${file.fieldname}`,
                            ),
                            false,
                        );
                    }
                } else if (
                    file.fieldname === 'video' ||
                    file.fieldname.startsWith('optionVideo_')
                ) {
                    if (!file.mimetype.startsWith('video/')) {
                        return callback(
                            new BadRequestException(
                                `Only video files are allowed for ${file.fieldname}`,
                            ),
                            false,
                        );
                    }
                }
                callback(null, true);
            },
            limits: { fileSize: 100 * 1024 * 1024 }, // 100MB max
        }),
    )
    async createProduct(
        @Request() request: any,
        @Query('action') action: 'draft' | 'publish' = 'draft',
        @UploadedFiles() files: Express.Multer.File[],
        @Body() body: any,
    ): Promise<{ success: boolean; message: string; data: WholesaleVariableProductResponseDto }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';

        const dto = this.parseFormDataBody(body);

        const allFiles = files || [];
        const imageFiles = allFiles.filter((f) => f.fieldname === 'images');
        const videoFile = allFiles.find((f) => f.fieldname === 'video');
        const sizeGuideImageFile = allFiles.find((f) => f.fieldname === 'sizeGuideImage');

        // Group option images: { "0": [file1, file2], "1": [file1] }
        const optionImageFiles: Record<string, Express.Multer.File[]> = {};
        const optionVideoFiles: Record<string, Express.Multer.File> = {};

        for (const file of allFiles) {
            const imgMatch = file.fieldname.match(/^optionImage_(\d+)$/);
            if (imgMatch) {
                const key = imgMatch[1];
                if (!optionImageFiles[key]) optionImageFiles[key] = [];
                optionImageFiles[key].push(file);
                continue;
            }
            const vidMatch = file.fieldname.match(/^optionVideo_(\d+)$/);
            if (vidMatch) {
                optionVideoFiles[vidMatch[1]] = file;
            }
        }

        // Validate size guide image size
        if (sizeGuideImageFile && sizeGuideImageFile.size > 10 * 1024 * 1024) {
            throw new BadRequestException('Size guide image exceeds 10MB limit');
        }

        const hasImageBearingLevel = (dto.variantLevels || []).some((l: any) => l.hasImages);

        // Product-level images/video are mutually exclusive with per-option media
        if (hasImageBearingLevel) {
            if (imageFiles.length > 0 || ((dto as any).imageIds?.length > 0)) {
                throw new BadRequestException(
                    'Product-level images cannot be used when a variant level has hasImages=true. ' +
                        'Use optionImage_{idx} for per-option images.',
                );
            }
            if (videoFile || (dto as any).videoId || (dto as any).videoType) {
                throw new BadRequestException(
                    'Product-level video cannot be used when a variant level has hasImages=true. ' +
                        'Set video per option inside the variantLevels JSON.',
                );
            }
        }

        if (!isDraft && dto.hasSizeGuide === true && !sizeGuideImageFile) {
            throw new BadRequestException('Size guide image is required when hasSizeGuide is true');
        }

        // Publish-time validations
        if (!isDraft) {
            if (!dto.variantLevels || dto.variantLevels.length === 0) {
                throw new BadRequestException('At least one variant level is required');
            }
            if (!dto.variants || dto.variants.length === 0) {
                throw new BadRequestException('At least one variant configuration is required');
            }
            for (const level of dto.variantLevels) {
                if (!level.options || level.options.length < 2) {
                    throw new BadRequestException(
                        `Variant level "${level.name}" must have at least 2 options`,
                    );
                }
            }
            const imageLevels = dto.variantLevels.filter((l: any) => l.hasImages);
            if (imageLevels.length > 1) {
                throw new BadRequestException('Only one variant level can have images');
            }
            if (!hasImageBearingLevel) {
                const hasImages =
                    imageFiles.length > 0 ||
                    ((dto as any).imageIds && (dto as any).imageIds.length > 0);
                if (!hasImages) {
                    throw new BadRequestException(
                        'At least 1 product image is required when no variant level has images.',
                    );
                }
            } else {
                const imageBearingLevel = dto.variantLevels.find((l: any) => l.hasImages);
                const hasAnyOptionImages = imageBearingLevel.options.some((o: any, oi: number) => {
                    return (o.images && o.images.length > 0) || optionImageFiles[`${oi}`]?.length > 0;
                });
                if (!hasAnyOptionImages) {
                    throw new BadRequestException(
                        `Variant level "${imageBearingLevel.name}" is marked as image-bearing but no options have images.`,
                    );
                }
            }
        }

        const product = await this.wholesaleVariableProductService.createProduct(
            sellerId,
            dto,
            isDraft,
            imageFiles,
            videoFile,
            sizeGuideImageFile,
            optionImageFiles,
            optionVideoFiles,
        );

        return {
            success: true,
            message: isDraft
                ? 'Wholesale variable product saved as draft successfully'
                : 'Wholesale variable product submitted for review successfully',
            data: product,
        };
    }

    /**
     * Get a wholesale variable product by ID
     *
     * GET /partners/ecommerce/products/wholesale-variable/:id
     */
    @Get(':id')
    @HttpCode(HttpStatus.OK)
    async getProduct(
        @Request() request: any,
        @Param('id') id: string,
    ): Promise<{ success: boolean; data: WholesaleVariableProductResponseDto }> {
        const sellerId = request.user.id;
        const product = await this.wholesaleVariableProductService.getProduct(id, sellerId);
        return { success: true, data: product };
    }

    /**
     * List wholesale variable products for the authenticated seller
     *
     * GET /partners/ecommerce/products/wholesale-variable
     *
     * Query params: status, search, categoryId, brandId, discountType,
     *               availability, page, limit, sortBy, sortOrder, startDate, endDate
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async listProducts(
        @Request() request: any,
        @Query() query: WholesaleVariableProductQueryDto,
    ): Promise<PaginatedWholesaleVariableProductResponseDto> {
        const sellerId = request.user.id;
        return this.wholesaleVariableProductService.listProducts(sellerId, query);
    }

    /**
     * Update a wholesale variable product (base info + pricing, Save as Draft OR Submit for Review)
     *
     * PUT /partners/ecommerce/products/wholesale-variable/:id?action=draft
     * PUT /partners/ecommerce/products/wholesale-variable/:id?action=publish  (default)
     *
     * Query Parameters:
     * - action: "draft" — save changes without submitting for review (only when product is
     *           currently DRAFT; ignored for APPROVED / REJECTED / INACTIVE products).
     *           "publish" — submit for review immediately (default, backwards-compatible).
     *
     * Content-Type: application/json
     */
    @Put(':id')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(AnyFilesInterceptor({
        fileFilter: (_req, file, cb) => {
            if (
                file.fieldname === 'images' ||
                file.fieldname === 'sizeGuideImage' ||
                file.fieldname.startsWith('optionImage_')
            ) {
                if (!file.mimetype.startsWith('image/')) {
                    return cb(new BadRequestException(`Only image files are allowed for ${file.fieldname}`), false);
                }
            } else if (file.fieldname === 'video' || file.fieldname.startsWith('optionVideo_')) {
                if (file.mimetype !== 'video/mp4') {
                    return cb(new BadRequestException('Only MP4 video format is allowed'), false);
                }
            }
            cb(null, true);
        },
        limits: { fileSize: 100 * 1024 * 1024 },
    }))
    async updateProduct(
        @Request() request: any,
        @Param('id') id: string,
        @UploadedFiles() files: Express.Multer.File[],
        @Body() body: any,
        @Query('action') action: 'draft' | 'publish' = 'publish',
    ): Promise<{ success: boolean; message: string; data: WholesaleVariableProductResponseDto }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';
        const dto = this.parseFormDataBody(body) as UpdateWholesaleVariableProductDto;

        const allFiles = files || [];
        const imageFiles = allFiles.filter(f => f.fieldname === 'images');
        for (const f of imageFiles) {
            if (f.size > 10 * 1024 * 1024) {
                throw new BadRequestException(`Image file "${f.originalname}" exceeds 10MB limit`);
            }
        }
        const videoFile = allFiles.find(f => f.fieldname === 'video');

        // Group per-option image/video files: optionImage_{optionIndex}, optionVideo_{optionIndex}
        const optionImageFiles: Record<string, Express.Multer.File[]> = {};
        const optionVideoFiles: Record<string, Express.Multer.File> = {};
        for (const file of allFiles) {
            const imgMatch = file.fieldname.match(/^optionImage_(\d+)$/);
            if (imgMatch) {
                const key = imgMatch[1];
                if (!optionImageFiles[key]) optionImageFiles[key] = [];
                optionImageFiles[key].push(file);
                continue;
            }
            const vidMatch = file.fieldname.match(/^optionVideo_(\d+)$/);
            if (vidMatch) {
                optionVideoFiles[vidMatch[1]] = file;
            }
        }

        const product = await this.wholesaleVariableProductService.updateProduct(
            id,
            sellerId,
            dto,
            isDraft,
            imageFiles.length > 0 ? imageFiles : undefined,
            videoFile,
            optionImageFiles,
            optionVideoFiles,
        );
        return {
            success: true,
            message: isDraft
                ? 'Wholesale variable product draft saved successfully'
                : 'Wholesale variable product updated and submitted for review successfully',
            data: product,
        };
    }

    /**
     * Update a single variant (per-variant settings only)
     *
     * PATCH /partners/ecommerce/products/wholesale-variable/variants/:variantId
     * Content-Type: application/json
     *
     * Updatable fields: availability, stock, hasSellerSku, sellerSku,
     *                   packageWeight, packageLength, packageWidth, packageHeight
     */
    @Patch('variants/:variantId')
    @HttpCode(HttpStatus.OK)
    async updateVariant(
        @Request() request: any,
        @Param('variantId') variantId: string,
        @Body() dto: UpdateWholesaleVariantDto,
    ): Promise<{ success: boolean; message: string; data: WholesaleProductVariantResponseDto }> {
        const sellerId = request.user.id;
        const variant = await this.wholesaleVariableProductService.updateVariant(
            variantId,
            sellerId,
            dto,
        );
        return { success: true, message: 'Variant updated successfully', data: variant };
    }

    /**
     * Bulk edit variants for a product
     *
     * POST /partners/ecommerce/products/wholesale-variable/:id/bulk-edit
     * Content-Type: application/json
     *
     * Body: { variantIds?, availability?, stock?, hasSellerSku?, sellerSku?,
     *         packageWeight?, packageLength?, packageWidth?, packageHeight?,
     *         resetToDefaults? }
     */
    @Post(':id/bulk-edit')
    @HttpCode(HttpStatus.OK)
    async bulkEditVariants(
        @Request() request: any,
        @Param('id') id: string,
        @Body() dto: BulkUpdateWholesaleVariantsDto,
    ): Promise<{ success: boolean; message: string; data: WholesaleBulkEditResultDto }> {
        const sellerId = request.user.id;
        const result = await this.wholesaleVariableProductService.bulkEditVariants(
            id,
            sellerId,
            dto,
        );
        return {
            success: true,
            message: `${result.updatedCount} variant(s) updated successfully`,
            data: result,
        };
    }

    // ============================================
    // FORM-DATA PARSING
    // ============================================

    private parseFormDataBody(
        body: any,
    ): CreateWholesaleVariableProductDto | CreateWholesaleVariableProductDraftDto {
        const dto: any = {};

        // String fields
        const stringFields = [
            'title',
            'categoryLevel3Id',
            'brandId',
            'pendingBrandName',
            'condition',
            'overview',
            'videoUrl',
            'videoType',
            'videoId',
            'importCountryId',
            'warrantyType',
            'warrantyUnit',
            'warrantyPolicy',
            'discountType',       // wholesale-specific
            'defaultSellerSku',   // wholesale-specific
        ];

        for (const field of stringFields) {
            if (body[field] !== undefined && body[field] !== '') {
                dto[field] = body[field];
            }
        }

        // Number fields
        const numberFields = [
            'defaultStock',
            'defaultPackageWeight',
            'defaultPackageLength',
            'defaultPackageWidth',
            'defaultPackageHeight',
            'estimatedShippingDays',
            'warrantyPeriod',
        ];

        for (const field of numberFields) {
            if (body[field] !== undefined && body[field] !== '') {
                const parsed = parseFloat(body[field]);
                if (!isNaN(parsed)) dto[field] = parsed;
            }
        }

        // Boolean fields
        const booleanFields = [
            'availability',
            'isImported',
            'hasSizeGuide',
            'defaultHasSellerSku',
        ];

        for (const field of booleanFields) {
            if (body[field] !== undefined) {
                dto[field] =
                    body[field] === true || body[field] === 'true' || body[field] === '1';
            }
        }

        // Array string fields
        const arrayStringFields = ['highlights', 'imageIds'];
        for (const field of arrayStringFields) {
            if (body[field] !== undefined) {
                dto[field] = Array.isArray(body[field]) ? body[field] : [body[field]];
                dto[field] = dto[field].filter((v: string) => v !== '');
            }
        }

        // JSON fields
        const jsonFields = [
            'specifications',
            'whatInBox',
            'freeItems',
            'priceTiers',
            'variantLevels',
            'variants',
        ];

        for (const field of jsonFields) {
            if (body[field] !== undefined && body[field] !== '') {
                try {
                    dto[field] =
                        typeof body[field] === 'string' ? JSON.parse(body[field]) : body[field];
                } catch {
                    throw new BadRequestException(`Invalid JSON in ${field} field`);
                }
            }
        }

        return dto;
    }
}
