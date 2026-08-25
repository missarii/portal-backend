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
import { VariableProductService } from './services/variable-product.service';
import {
    CreateVariableProductDto,
    CreateVariableProductDraftDto,
    UpdateVariableProductDto,
    UpdateVariantDto,
    BulkEditVariantsDto,
    VariableProductQueryDto,
    VariableProductResponseDto,
    PaginatedVariableProductResponseDto,
    ProductVariantResponseDto,
    BulkEditResultDto,
} from './dto';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

/**
 * Variable Product Controller
 * Handles HTTP requests for variable (multi-variant) product management
 *
 * Base Path: /partners/ecommerce/products/variable
 * All endpoints require seller authentication
 */
@Controller('partners/ecommerce/products/variable')
@UseGuards(SellerJwtAuthGuard)
export class VariableProductController {
    constructor(private readonly variableProductService: VariableProductService) {}

    /**
     * Create a new variable product (Save as Draft OR Publish for Review)
     *
     * Content-Type: multipart/form-data
     *
     * POST /partners/ecommerce/products/variable?action=draft (default)
     * POST /partners/ecommerce/products/variable?action=publish
     *
     * Query Parameters:
     * - action: "draft" (save as draft) or "publish" (submit for review)
     *
     * File Fields:
     * - video: File - Video file upload (when videoType=UPLOAD, max 100MB)
     * - sizeGuideImage: File - Size guide image (when hasSizeGuide=true, max 10MB)
     *
     * - optionImage_{optionIndex}: Images for the option (only for the hasImages=true level)
     * - optionVideo_{optionIndex}: Video for the option (only for the hasImages=true level)
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @UseInterceptors(
        AnyFilesInterceptor({
            fileFilter: (_req: any, file: Express.Multer.File, callback: (error: Error | null, acceptFile: boolean) => void) => {
                if (file.fieldname === 'images') {
                    if (!file.mimetype.startsWith('image/')) {
                        return callback(
                            new BadRequestException('Only image files are allowed for images'),
                            false,
                        );
                    }
                } else if (file.fieldname === 'sizeGuideImage') {
                    if (!file.mimetype.startsWith('image/')) {
                        return callback(
                            new BadRequestException('Only image files are allowed for sizeGuideImage'),
                            false,
                        );
                    }
                } else if (file.fieldname === 'video') {
                    if (!file.mimetype.startsWith('video/')) {
                        return callback(
                            new BadRequestException('Only video files are allowed for video'),
                            false,
                        );
                    }
                } else if (file.fieldname.startsWith('optionImage_')) {
                    if (!file.mimetype.startsWith('image/')) {
                        return callback(
                            new BadRequestException(`Only image files are allowed for ${file.fieldname}`),
                            false,
                        );
                    }
                } else if (file.fieldname.startsWith('optionVideo_')) {
                    if (!file.mimetype.startsWith('video/')) {
                        return callback(
                            new BadRequestException(`Only video files are allowed for ${file.fieldname}`),
                            false,
                        );
                    }
                }
                callback(null, true);
            },
            limits: {
                fileSize: 100 * 1024 * 1024, // 100MB max (for video files)
            },
        }),
    )
    async createProduct(
        @Request() request: any,
        @Query('action') action: 'draft' | 'publish' = 'draft',
        @UploadedFiles() files: Express.Multer.File[],
        @Body() body: any,
    ): Promise<{
        success: boolean;
        message: string;
        data: VariableProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';

        // Parse form-data body into DTO
        const dto = this.parseFormDataBody(body);

        // Extract named files
        const allFiles = files || [];
        const imageFiles = allFiles.filter(f => f.fieldname === 'images');
        const videoFile = allFiles.find(f => f.fieldname === 'video');
        const sizeGuideImageFile = allFiles.find(f => f.fieldname === 'sizeGuideImage');

        // Group option image files by optionIndex only: { "0": [file1, file2], "1": [file1] }
        // Field name pattern: optionImage_{optionIndex}
        // Only ONE level can have hasImages=true, so levelIndex is not needed for images.
        // The backend finds that level via hasImages and maps by optionIndex within it.
        const optionImageFiles: Record<string, Express.Multer.File[]> = {};

        // Group option video files by optionIndex only: { "0": file, "1": file }
        // Field name pattern: optionVideo_{optionIndex}
        // Only the image-bearing level (hasImages=true) supports videos per option,
        // so levelIndex is not needed — same as images.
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
                const key = vidMatch[1]; // just optionIndex
                optionVideoFiles[key] = file; // max 1 video per option
            }
        }

        // Validate size guide image size (max 10MB)
        if (sizeGuideImageFile && sizeGuideImageFile.size > 10 * 1024 * 1024) {
            throw new BadRequestException('Size guide image exceeds 10MB limit');
        }

        // Determine if any variant level has hasImages=true
        const hasImageBearingLevel = (dto.variantLevels || []).some((l: any) => l.hasImages);

        // Product-level images and video are MUTUALLY EXCLUSIVE with per-option media.
        // When any level has hasImages=true, sellers must use optionImage_* / optionVideo_* instead.
        if (hasImageBearingLevel) {
            if (imageFiles.length > 0 || ((dto as any).imageIds?.length > 0)) {
                throw new BadRequestException(
                    'Product-level images (images / imageIds) cannot be used when a variant level has hasImages=true. ' +
                    'Use optionImage_{optionIndex} file fields for per-option images.',
                );
            }
            if (videoFile || (dto as any).videoId || (dto as any).videoType || (dto as any).videoUrl) {
                throw new BadRequestException(
                    'Product-level video (video / videoId / videoType / videoUrl) cannot be used when a variant level has hasImages=true. ' +
                    'Set video per option inside the variantLevels JSON.',
                );
            }
        }

        // Validate size guide image when hasSizeGuide=true (only for publish)
        if (!isDraft && dto.hasSizeGuide === true && !sizeGuideImageFile) {
            throw new BadRequestException('Size guide image is required when hasSizeGuide is true');
        }

        // Validate variant configuration for publish
        if (!isDraft) {
            if (!dto.variantLevels || dto.variantLevels.length === 0) {
                throw new BadRequestException('At least one variant level is required');
            }

            if (!dto.variants || dto.variants.length === 0) {
                throw new BadRequestException('At least one variant configuration is required');
            }

            // Check that each level has at least 2 options
            for (const level of dto.variantLevels) {
                if (!level.options || level.options.length < 2) {
                    throw new BadRequestException(
                        `Variant level "${level.name}" must have at least 2 options`,
                    );
                }
            }

            // Validate that only one level has images
            const imageLevels = dto.variantLevels.filter((l: any) => l.hasImages);
            if (imageLevels.length > 1) {
                throw new BadRequestException('Only one variant level can have images');
            }

            // If a level has images, validate that at least some options have images
            // (either direct uploads or mediaFileIds from DTO)
            for (const level of dto.variantLevels) {
                if (level.hasImages) {
                    const hasAnyImages = level.options.some((o: any, oi: number) => {
                        const hasDto = o.images && o.images.length > 0;
                        const hasUpload = optionImageFiles[`${oi}`]?.length > 0;
                        return hasDto || hasUpload;
                    });
                    if (!hasAnyImages) {
                        throw new BadRequestException(
                            `Variant level "${level.name}" is marked as image-bearing but no options have images`,
                        );
                    }
                }
            }

            // If NO level has hasImages=true, require at least 1 product-level image
            const hasImageBearingLevel = dto.variantLevels.some((l: any) => l.hasImages);
            if (!hasImageBearingLevel) {
                const hasImages = imageFiles.length > 0 || (dto.imageIds && dto.imageIds.length > 0);
                if (!hasImages) {
                    throw new BadRequestException(
                        'At least 1 product image is required when no variant level has images. ' +
                        'Upload images via the "images" field or provide imageIds from media center.',
                    );
                }
            }
        }

        // Create the product
        const product = await this.variableProductService.createProduct(
            sellerId,
            dto,
            isDraft,
            videoFile,
            sizeGuideImageFile,
            optionImageFiles,
            optionVideoFiles,
            imageFiles,
        );

        return {
            success: true,
            message: isDraft
                ? 'Variable product saved as draft successfully'
                : 'Variable product submitted for review successfully',
            data: product,
        };
    }

    /**
     * Get a variable product by ID
     *
     * GET /partners/ecommerce/products/variable/:id
     */
    @Get(':id')
    async getProduct(
        @Request() request: any,
        @Param('id') id: string,
    ): Promise<{
        success: boolean;
        data: VariableProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const product = await this.variableProductService.getProduct(id, sellerId);

        return {
            success: true,
            data: product,
        };
    }

    /**
     * List variable products with filters
     *
     * GET /partners/ecommerce/products/variable
     */
    @Get()
    async listProducts(
        @Request() request: any,
        @Query() query: VariableProductQueryDto,
    ): Promise<{
        success: boolean;
        data: PaginatedVariableProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const products = await this.variableProductService.listProducts(sellerId, query);

        return {
            success: true,
            data: products,
        };
    }

    /**
     * Update a variable product (Save as Draft OR Submit for Review)
     *
     * PUT /partners/ecommerce/products/variable/:id?action=draft
     * PUT /partners/ecommerce/products/variable/:id?action=publish  (default)
     *
     * Query Parameters:
     * - action: "draft" — save changes without submitting for review (only when product is
     *           currently DRAFT; ignored for APPROVED / REJECTED / INACTIVE products).
     *           "publish" — submit for review immediately (default, backwards-compatible).
     */
    @Put(':id')
    @UseInterceptors(AnyFilesInterceptor({
        fileFilter: (_req, file, cb) => {
            if (file.fieldname === 'images' || file.fieldname === 'sizeGuideImage' || file.fieldname.startsWith('optionImage_')) {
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
    ): Promise<{
        success: boolean;
        message: string;
        data: VariableProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';
        const dto = this.parseFormDataBody(body) as UpdateVariableProductDto;

        const allFiles = files || [];
        const imageFiles = allFiles.filter(f => f.fieldname === 'images');
        for (const f of imageFiles) {
            if (f.size > 10 * 1024 * 1024) {
                throw new BadRequestException(`Image file "${f.originalname}" exceeds 10MB limit`);
            }
        }
        const videoFile = allFiles.find(f => f.fieldname === 'video');

        // Group per-option image files: optionImage_{optionIndex} → { "0": [files], "1": [files] }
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

        const product = await this.variableProductService.updateProduct(
            id, sellerId, dto, isDraft,
            imageFiles.length > 0 ? imageFiles : undefined,
            videoFile,
            optionImageFiles,
            optionVideoFiles,
        );

        return {
            success: true,
            message: isDraft
                ? 'Variable product draft saved successfully'
                : 'Variable product updated and submitted for review successfully',
            data: product,
        };
    }

    /**
     * Update a single variant
     *
     * PATCH /partners/ecommerce/products/variable/variants/:variantId
     */
    @Patch('variants/:variantId')
    async updateVariant(
        @Request() request: any,
        @Param('variantId') variantId: string,
        @Body() dto: UpdateVariantDto,
    ): Promise<{
        success: boolean;
        message: string;
        data: ProductVariantResponseDto;
    }> {
        const sellerId = request.user.id;
        const variant = await this.variableProductService.updateVariant(variantId, sellerId, dto);

        return {
            success: true,
            message: 'Variant updated successfully',
            data: variant,
        };
    }

    /**
     * Bulk edit variants
     *
     * POST /partners/ecommerce/products/variable/:id/bulk-edit
     */
    @Post(':id/bulk-edit')
    async bulkEditVariants(
        @Request() request: any,
        @Param('id') id: string,
        @Body() dto: BulkEditVariantsDto,
    ): Promise<{
        success: boolean;
        message: string;
        data: BulkEditResultDto;
    }> {
        const sellerId = request.user.id;
        const result = await this.variableProductService.bulkEditVariants(id, sellerId, dto);

        return {
            success: true,
            message: `${result.updatedCount} variants updated successfully`,
            data: result,
        };
    }

    /**
     * Parse multipart/form-data body into structured DTO
     */
    private parseFormDataBody(body: any): CreateVariableProductDto | CreateVariableProductDraftDto {
        const dto: any = {};

        // String fields - direct assignment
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
        ];

        for (const field of stringFields) {
            if (body[field] !== undefined && body[field] !== '') {
                dto[field] = body[field];
            }
        }

        // Number fields - parse to number
        const numberFields = [
            'defaultPrice',
            'defaultOfferPrice',
            'defaultStock',
            'defaultPurchaseLimit',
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
                if (!isNaN(parsed)) {
                    dto[field] = parsed;
                }
            }
        }

        // Boolean fields
        const booleanFields = [
            'availability',
            'isImported',
            'hasSizeGuide',
            'changeTitleWithVariant',
        ];

        for (const field of booleanFields) {
            if (body[field] !== undefined) {
                dto[field] =
                    body[field] === true ||
                    body[field] === 'true' ||
                    body[field] === '1';
            }
        }

        // Date fields
        if (body.defaultOfferValidFrom) {
            dto.defaultOfferValidFrom = body.defaultOfferValidFrom;
        }
        if (body.defaultOfferValidTo) {
            dto.defaultOfferValidTo = body.defaultOfferValidTo;
        }

        // Array fields (string arrays — sent as repeated fields or single value)
        const arrayStringFields = ['highlights', 'imageIds'];
        for (const field of arrayStringFields) {
            if (body[field] !== undefined) {
                dto[field] = Array.isArray(body[field]) ? body[field] : [body[field]];
                dto[field] = dto[field].filter((v: string) => v !== '');
            }
        }

        // JSON fields - parse from string
        const jsonFields = [
            'specifications',
            'whatInBox',
            'freeItems',
            'variantLevels',
            'variants',
            'variantInfo',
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
