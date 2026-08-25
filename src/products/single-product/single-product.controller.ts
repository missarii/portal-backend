import {
    Controller,
    Get,
    Post,
    Put,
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
import { AnyFilesInterceptor, FileFieldsInterceptor } from '@nestjs/platform-express';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SingleProductService } from './services/single-product.service';
import {
    CreateSingleProductDto,
    CreateSingleProductDraftDto,
    UpdateSingleProductDto,
    ProductQueryDto,
    SingleProductResponseDto,
    PaginatedProductResponseDto,
} from './dto';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

/**
 * Single Product Controller
 * Handles HTTP requests for single product management
 *
 * Base Path: /partners/ecommerce/products/single
 * All endpoints require seller authentication
 */
@Controller('partners/ecommerce/products/single')
@UseGuards(SellerJwtAuthGuard)
export class SingleProductController {
    constructor(private readonly singleProductService: SingleProductService) {}

    /**
     * Create a new single product (Save as Draft OR Publish for Review)
     *
     * Content-Type: multipart/form-data
     *
     * POST /partners/ecommerce/products/single?action=draft (default)
     * POST /partners/ecommerce/products/single?action=publish
     *
     * Query Parameters:
     * - action: "draft" (save as draft) or "publish" (submit for review)
     *   Default: "draft"
     *
     * Image Sources (can use one or both):
     * - images[]: File[] - Direct upload from device (camera/gallery)
     * - imageIds[]: string[] - Media center file IDs
     *
     * File Fields:
     * - images[]: File[] - Direct upload from device (max 8 images, 10MB each)
     * - video: File - Video file upload (when videoType=UPLOAD, max 100MB)
     * - sizeGuideImage: File - Size guide image (when hasSizeGuide=true, max 10MB)
     *
     * Form Fields:
     * - title: string (required)
     * - categoryLevel3Id: string (required)
     * - brandId: string (optional)
     * - pendingBrandName: string (optional, for new brands)
     * - condition: "NEW" | "USED" | "REFURBISHED" (optional for draft)
     * - highlights[]: string[] (optional for draft)
     * - specifications: JSON string of [{name, value}] (optional for draft)
     * - overview: string (optional for draft)
     * - whatInBox: JSON string of [{name, quantity}] (optional)
     * - freeItems: JSON string of [{name, quantity}] (optional)
     * - videoType: "YOUTUBE" | "UPLOAD" (optional)
     * - videoUrl: string (required when videoType=YOUTUBE)
     * - hasSizeGuide: boolean (optional)
     * - availability: boolean (optional)
     * - price: number (optional for draft)
     * - hasOfferPrice: boolean (optional, if true then offerPrice fields required)
     * - offerPrice: number (required when hasOfferPrice=true)
     * - offerValidFrom: ISO date string (required when hasOfferPrice=true)
     * - offerValidTo: ISO date string (required when hasOfferPrice=true)
     * - stock: number (optional for draft)
     * - lowStockThreshold: number (optional)
     * - hasPurchaseLimit: boolean (optional, if true then purchaseLimit required)
     * - purchaseLimit: number (required when hasPurchaseLimit=true)
     * - hasSellerSku: boolean (optional, if true then sellerSku required)
     * - sellerSku: string (required when hasSellerSku=true)
     * - packageWeight: number in kg (optional for draft)
     * - packageLength: number in cm (optional for draft)
     * - packageWidth: number in cm (optional for draft)
     * - packageHeight: number in cm (optional for draft)
     * - isImported: boolean (optional)
     * - importCountryId: string (CUID, optional)
     * - estimatedShippingDays: number (optional)
     * - warrantyType: "NO_WARRANTY" | "SELLER_WARRANTY" | "MANUFACTURER_WARRANTY" (optional for draft)
     * - warrantyPeriod: number (optional)
     * - warrantyUnit: "MONTHS" | "YEARS" (optional)
     * - warrantyPolicy: string (optional)
     * - metaTitle: string (optional)
     * - metaDescription: string (optional)
     * - searchKeywords[]: string[] (optional)
     *
     * Behavior:
     * - action=draft: Saves product with DRAFT status, relaxed validation
     * - action=publish: Saves product with PENDING status, strict validation
     *
     * @param request - HTTP request with authenticated seller
     * @param action - Action type: "draft" or "publish"
     * @param files - Uploaded files (images, video, sizeGuideImage)
     * @param body - Product creation data as form fields
     * @returns Created product
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @UseInterceptors(
        FileFieldsInterceptor(
            [
                { name: 'images', maxCount: 8 },
                { name: 'video', maxCount: 1 },
                { name: 'sizeGuideImage', maxCount: 1 },
            ],
            {
                fileFilter: (req, file, callback) => {
                    if (file.fieldname === 'images' || file.fieldname === 'sizeGuideImage') {
                        // Only accept image files for images and sizeGuideImage
                        if (!file.mimetype.startsWith('image/')) {
                            return callback(
                                new BadRequestException(
                                    `Only image files are allowed for ${file.fieldname}`,
                                ),
                                false,
                            );
                        }
                    } else if (file.fieldname === 'video') {
                        // Only accept MP4 video format (must match media center validation)
                        if (file.mimetype !== 'video/mp4') {
                            return callback(
                                new BadRequestException(
                                    'Only MP4 video format is allowed'
                                ),
                                false,
                            );
                        }
                    }
                    callback(null, true);
                },
                limits: {
                    fileSize: 100 * 1024 * 1024, // 100MB max (for video files)
                },
            },
        ),
    )
    async createProduct(
        @Request() request: any,
        @Query('action') action: 'draft' | 'publish' = 'draft',
        @UploadedFiles()
        files: {
            images?: Express.Multer.File[];
            video?: Express.Multer.File[];
            sizeGuideImage?: Express.Multer.File[];
        },
        @Body() body: any,
    ): Promise<{
        success: boolean;
        message: string;
        data: SingleProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';

        // Parse form-data body into DTO
        const dto = this.parseFormDataBody(body);

        // Validate the DTO
        await this.validateDto(dto, isDraft);

        // Extract files
        const imageFiles = files?.images || [];
        const videoFile = files?.video?.[0];
        const sizeGuideImageFile = files?.sizeGuideImage?.[0];

        // Validate that we have at least one image source
        const hasFiles = imageFiles.length > 0;
        const hasImageIds = dto.imageIds && dto.imageIds.length > 0;

        if (!isDraft && !hasFiles && !hasImageIds) {
            throw new BadRequestException(
                'At least one image is required. Provide image files and/or imageIds from media center.',
            );
        }

        // Validate total image count (files + imageIds combined)
        const totalImages = imageFiles.length + (dto.imageIds?.length || 0);
        if (totalImages > 8) {
            throw new BadRequestException(
                `Maximum 8 images allowed. You provided ${totalImages} images.`,
            );
        }

        // Validate image file sizes (max 10MB each)
        for (const imageFile of imageFiles) {
            if (imageFile.size > 10 * 1024 * 1024) {
                throw new BadRequestException(
                    `Image file "${imageFile.originalname}" exceeds 10MB limit`,
                );
            }
        }

        // Validate size guide image size (max 10MB)
        if (sizeGuideImageFile && sizeGuideImageFile.size > 10 * 1024 * 1024) {
            throw new BadRequestException('Size guide image exceeds 10MB limit');
        }

        // Validate size guide image when hasSizeGuide=true (only for publish)
        if (!isDraft && dto.hasSizeGuide === true && !sizeGuideImageFile) {
            throw new BadRequestException(
                'Size guide image is required when hasSizeGuide is true',
            );
        }

        // Create the product
        const product = await this.singleProductService.createProduct(
            sellerId,
            dto,
            isDraft,
            imageFiles.length > 0 ? imageFiles : undefined,
            videoFile,
            sizeGuideImageFile,
        );

        return {
            success: true,
            message: isDraft
                ? 'Product saved as draft successfully'
                : 'Product submitted for review successfully',
            data: product,
        };
    }

    /**
     * Parse multipart/form-data body into structured DTO
     * Handles type conversions and JSON parsing for complex fields
     */
    private parseFormDataBody(body: any): CreateSingleProductDto | CreateSingleProductDraftDto {
        const dto: any = {};

        // String fields - direct assignment
        const stringFields = [
            'title',
            'categoryLevel1Id',
            'categoryLevel2Id',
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
            'sellerSku',
            'metaTitle',
            'metaDescription',
        ];

        for (const field of stringFields) {
            if (body[field] !== undefined && body[field] !== '') {
                dto[field] = body[field];
            }
        }

        // Number fields - parse to number
        const numberFields = [
            'price',
            'offerPrice',
            'stock',
            'lowStockThreshold',
            'purchaseLimit',
            'packageWeight',
            'packageLength',
            'packageWidth',
            'packageHeight',
            'estimatedShippingDays',
            'warrantyPeriod',
        ];

        for (const field of numberFields) {
            if (body[field] !== undefined && body[field] !== '') {
                const parsed = parseFloat(body[field]);
                if (!isNaN(parsed) && parsed !== 0) {
                    dto[field] = parsed;
                }
            }
        }

        // Boolean fields
        if (body.availability !== undefined) {
            dto.availability =
                body.availability === true ||
                body.availability === 'true' ||
                body.availability === '1';
        }

        if (body.isImported !== undefined) {
            dto.isImported =
                body.isImported === true ||
                body.isImported === 'true' ||
                body.isImported === '1';
        }

        if (body.hasSizeGuide !== undefined) {
            dto.hasSizeGuide =
                body.hasSizeGuide === true ||
                body.hasSizeGuide === 'true' ||
                body.hasSizeGuide === '1';
        }

        if (body.hasOfferPrice !== undefined) {
            dto.hasOfferPrice =
                body.hasOfferPrice === true ||
                body.hasOfferPrice === 'true' ||
                body.hasOfferPrice === '1';
        }

        if (body.hasSellerSku !== undefined) {
            dto.hasSellerSku =
                body.hasSellerSku === true ||
                body.hasSellerSku === 'true' ||
                body.hasSellerSku === '1';
        }

        if (body.hasPurchaseLimit !== undefined) {
            dto.hasPurchaseLimit =
                body.hasPurchaseLimit === true ||
                body.hasPurchaseLimit === 'true' ||
                body.hasPurchaseLimit === '1';
        }

        // Date fields
        if (body.offerValidFrom) {
            dto.offerValidFrom = new Date(body.offerValidFrom);
        }
        if (body.offerValidTo) {
            dto.offerValidTo = new Date(body.offerValidTo);
        }

        // Array fields - handle both single value and array
        const arrayStringFields = ['highlights', 'imageIds', 'searchKeywords'];
        for (const field of arrayStringFields) {
            if (body[field] !== undefined) {
                // Form-data may send as single value or array
                dto[field] = Array.isArray(body[field]) ? body[field] : [body[field]];
                // Filter out empty strings
                dto[field] = dto[field].filter((v: string) => v !== '');
            }
        }

        // JSON fields - parse from string
        const jsonFields = ['specifications', 'whatInBox', 'freeItems'];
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

    /**
     * Validate the parsed DTO using class-validator
     */
    private async validateDto(dto: any, isDraft: boolean): Promise<void> {
        // Convert plain object to class instance so validators can run
        const dtoInstance = isDraft
            ? plainToInstance(CreateSingleProductDraftDto, dto)
            : plainToInstance(CreateSingleProductDto, dto);

        // Run validation
        const errors = await validate(dtoInstance, {
            whitelist: true,
            forbidNonWhitelisted: false,
        });

        if (errors.length > 0) {
            // Format validation errors
            const messages = errors.map(error => {
                const constraints = error.constraints;
                if (constraints) {
                    return Object.values(constraints).join(', ');
                }
                return `Validation failed for ${error.property}`;
            });

            throw new BadRequestException({
                message: 'Validation failed',
                errors: messages,
            });
        }
    }

    /**
     * Update a product (Save as Draft OR Submit for Review)
     *
     * PUT /partners/ecommerce/products/single/:id?action=draft
     * PUT /partners/ecommerce/products/single/:id?action=publish  (default)
     *
     * Query Parameters:
     * - action: "draft" — save changes without submitting for review (only works when product is
     *           currently DRAFT; ignored for APPROVED / REJECTED / INACTIVE products).
     *           "publish" — submit for review immediately (default behaviour, backwards-compatible).
     *
     * @param request - HTTP request with authenticated seller
     * @param id - Internal CUID or formatted productId
     * @param dto - Updated product data (partial)
     * @param action - "draft" | "publish" (default: "publish")
     * @returns Updated product
     */
    @Put(':id')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(
        FileFieldsInterceptor(
            [
                { name: 'images', maxCount: 8 },
                { name: 'video', maxCount: 1 },
                { name: 'sizeGuideImage', maxCount: 1 },
            ],
            {
                fileFilter: (req, file, callback) => {
                    if (file.fieldname === 'images' || file.fieldname === 'sizeGuideImage') {
                        if (!file.mimetype.startsWith('image/')) {
                            return callback(
                                new BadRequestException(`Only image files are allowed for ${file.fieldname}`),
                                false,
                            );
                        }
                    } else if (file.fieldname === 'video') {
                        if (file.mimetype !== 'video/mp4') {
                            return callback(
                                new BadRequestException('Only MP4 video format is allowed'),
                                false,
                            );
                        }
                    }
                    callback(null, true);
                },
                limits: { fileSize: 100 * 1024 * 1024 },
            },
        ),
    )
    async updateProduct(
        @Request() request: any,
        @Param('id') id: string,
        @UploadedFiles()
        files: {
            images?: Express.Multer.File[];
            video?: Express.Multer.File[];
            sizeGuideImage?: Express.Multer.File[];
        },
        @Body() body: any,
        @Query('action') action: 'draft' | 'publish' = 'publish',
    ): Promise<{
        success: boolean;
        message: string;
        data: SingleProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';
        const dto = this.parseFormDataBody(body) as UpdateSingleProductDto;

        const imageFiles = files?.images || [];
        for (const f of imageFiles) {
            if (f.size > 10 * 1024 * 1024) {
                throw new BadRequestException(`Image file "${f.originalname}" exceeds 10MB limit`);
            }
        }
        const sizeGuideImageFile = files?.sizeGuideImage?.[0];
        if (sizeGuideImageFile && sizeGuideImageFile.size > 10 * 1024 * 1024) {
            throw new BadRequestException('Size guide image exceeds 10MB limit');
        }

        const product = await this.singleProductService.updateProduct(
            id,
            sellerId,
            dto,
            isDraft,
            imageFiles.length > 0 ? imageFiles : undefined,
            files?.video?.[0],
            sizeGuideImageFile,
        );

        return {
            success: true,
            message: isDraft
                ? 'Product draft saved successfully'
                : 'Product updated and submitted for review successfully',
            data: product,
        };
    }

    /**
     * Get a single product by ID
     *
     * GET /partners/ecommerce/products/single/:productId
     *
     * @param request - HTTP request with authenticated seller
     * @param productId - Product ID (PRD-LK-EC-XXXXXXXX)
     * @returns Product details
     */
    @Get(':id')
    @HttpCode(HttpStatus.OK)
    async getProduct(
        @Request() request: any,
        @Param('id') id: string,
    ): Promise<{
        success: boolean;
        message: string;
        data: SingleProductResponseDto;
    }> {
        const sellerId = request.user.id;
        const product = await this.singleProductService.getProduct(id, sellerId);

        return {
            success: true,
            message: 'Product retrieved successfully',
            data: product,
        };
    }

    /**
     * List all products for authenticated seller with filters
     *
     * GET /partners/ecommerce/products/single
     *
     * Query Parameters:
     * - status: Filter by product status
     * - search: Search in title
     * - categoryId: Filter by category
     * - brandId: Filter by brand
     * - availability: Filter by availability
     * - page: Page number (default: 1)
     * - limit: Items per page (default: 20, max: 100)
     * - sortBy: Sort field (default: createdAt)
     * - sortOrder: Sort order (default: desc)
     * - startDate: Filter by creation date (from)
     * - endDate: Filter by creation date (to)
     * - minPrice: Minimum price filter
     * - maxPrice: Maximum price filter
     *
     * @param request - HTTP request with authenticated seller
     * @param query - Query parameters
     * @returns Paginated product list
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async listProducts(
        @Request() request: any,
        @Query() query: ProductQueryDto,
    ): Promise<PaginatedProductResponseDto> {
        const sellerId = request.user.id;
        return this.singleProductService.listProducts(sellerId, query);
    }
}