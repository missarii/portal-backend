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
import { WholesaleSingleProductService } from './services/wholesale-single-product.service';
import {
    CreateWholesaleSingleProductDto,
    CreateWholesaleSingleProductDraftDto,
    UpdateWholesaleSingleProductDto,
    WholesaleSingleProductQueryDto,
    WholesaleSingleProductResponseDto,
    PaginatedWholesaleProductResponseDto,
} from './dto';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

/**
 * Wholesale Single Product Controller
 *
 * Base Path: /partners/ecommerce/products/wholesale-single
 * All endpoints require seller authentication.
 *
 * Pricing section differs from Single Product:
 *   - No price / offerPrice / offerValidFrom / offerValidTo / purchaseLimit
 *   + discountType (select one of 6 types)
 *   + priceTiers   (JSON array, structure depends on discountType)
 *
 * Everything else (images, video, size guide, highlights, specs, overview,
 * warranty, logistics, import info) is identical to Single Product.
 */
@Controller('partners/ecommerce/products/wholesale-single')
@UseGuards(SellerJwtAuthGuard)
export class WholesaleSingleProductController {
    constructor(
        private readonly wholesaleSingleProductService: WholesaleSingleProductService,
    ) {}

    /**
     * Create a new wholesale single product (Save as Draft OR Publish for Review)
     *
     * POST /partners/ecommerce/products/wholesale-single?action=draft   (default)
     * POST /partners/ecommerce/products/wholesale-single?action=publish
     *
     * Content-Type: multipart/form-data
     *
     * Form Fields — same as Single Product EXCEPT:
     *   - REMOVED: price, hasOfferPrice, offerPrice, offerValidFrom, offerValidTo, hasPurchaseLimit, purchaseLimit
     *   - ADDED:   discountType, priceTiers (JSON string)
     *
     * priceTiers JSON format (depends on discountType):
     *
     *   FIXED_PRICE:
     *     [{ "minQuantity": 10, "unitPrice": 500 }]
     *
     *   DISCOUNT_AMOUNT:
     *     [{ "minQuantity": 10, "unitPrice": 500, "discountAmount": 50 }]
     *     → finalUnitPrice computed server-side
     *
     *   DISCOUNT_PERCENTAGE:
     *     [{ "minQuantity": 10, "unitPrice": 500, "discountPercentage": 10 }]
     *     → finalUnitPrice computed server-side
     *
     *   CARTON_FIXED_PRICE:
     *     [{ "minCartons": 1, "cartonPrice": 5000, "unitsPerCarton": 10 }]
     *     → unitPrice computed server-side
     *
     *   CARTON_DISCOUNT_AMOUNT:
     *     [{ "minCartons": 1, "cartonPrice": 5000, "unitsPerCarton": 10, "discountAmount": 500 }]
     *     → finalCartonPrice + unitPrice computed server-side
     *
     *   CARTON_DISCOUNT_PERCENTAGE:
     *     [{ "minCartons": 1, "cartonPrice": 5000, "unitsPerCarton": 10, "discountPercentage": 10 }]
     *     → finalCartonPrice + unitPrice computed server-side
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
                        if (!file.mimetype.startsWith('image/')) {
                            return callback(
                                new BadRequestException(
                                    `Only image files are allowed for ${file.fieldname}`,
                                ),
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
                limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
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
    ): Promise<{ success: boolean; message: string; data: WholesaleSingleProductResponseDto }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';

        const dto = this.parseFormDataBody(body);

        await this.validateDto(dto, isDraft);

        const imageFiles = files?.images || [];
        const videoFile = files?.video?.[0];
        const sizeGuideImageFile = files?.sizeGuideImage?.[0];

        const hasFiles = imageFiles.length > 0;
        const hasImageIds = dto.imageIds && dto.imageIds.length > 0;

        if (!hasFiles && !hasImageIds) {
            throw new BadRequestException(
                'At least one image is required. Provide image files and/or imageIds from media center.',
            );
        }

        const totalImages = imageFiles.length + (dto.imageIds?.length || 0);
        if (totalImages > 8) {
            throw new BadRequestException(`Maximum 8 images allowed. You provided ${totalImages}.`);
        }

        for (const imageFile of imageFiles) {
            if (imageFile.size > 10 * 1024 * 1024) {
                throw new BadRequestException(
                    `Image "${imageFile.originalname}" exceeds 10MB limit`,
                );
            }
        }

        if (sizeGuideImageFile && sizeGuideImageFile.size > 10 * 1024 * 1024) {
            throw new BadRequestException('Size guide image exceeds 10MB limit');
        }

        if (!isDraft && dto.hasSizeGuide === true && !sizeGuideImageFile) {
            throw new BadRequestException('Size guide image is required when hasSizeGuide is true');
        }

        const product = await this.wholesaleSingleProductService.createProduct(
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
                ? 'Wholesale product saved as draft successfully'
                : 'Wholesale product submitted for review successfully',
            data: product,
        };
    }

    /**
     * Update a wholesale single product (Save as Draft OR Submit for Review)
     *
     * PUT /partners/ecommerce/products/wholesale-single/:id?action=draft
     * PUT /partners/ecommerce/products/wholesale-single/:id?action=publish  (default)
     *
     * Query Parameters:
     * - action: "draft" — save changes without submitting for review (only when product is
     *           currently DRAFT; ignored for APPROVED / REJECTED / INACTIVE products).
     *           "publish" — submit for review immediately (default, backwards-compatible).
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
    ): Promise<{ success: boolean; message: string; data: WholesaleSingleProductResponseDto }> {
        const sellerId = request.user.id;
        const isDraft = action === 'draft';
        const dto = this.parseFormDataBody(body) as UpdateWholesaleSingleProductDto;

        const imageFiles = files?.images || [];
        for (const f of imageFiles) {
            if (f.size > 10 * 1024 * 1024) {
                throw new BadRequestException(`Image file "${f.originalname}" exceeds 10MB limit`);
            }
        }

        const product = await this.wholesaleSingleProductService.updateProduct(
            id,
            sellerId,
            dto,
            isDraft,
            imageFiles.length > 0 ? imageFiles : undefined,
            files?.video?.[0],
        );

        return {
            success: true,
            message: isDraft
                ? 'Wholesale product draft saved successfully'
                : 'Wholesale product updated and submitted for review successfully',
            data: product,
        };
    }

    /**
     * Get a wholesale single product by ID
     *
     * GET /partners/ecommerce/products/wholesale-single/:productId
     */
    @Get(':id')
    @HttpCode(HttpStatus.OK)
    async getProduct(
        @Request() request: any,
        @Param('id') id: string,
    ): Promise<{ success: boolean; message: string; data: WholesaleSingleProductResponseDto }> {
        const sellerId = request.user.id;
        const product = await this.wholesaleSingleProductService.getProduct(id, sellerId);

        return {
            success: true,
            message: 'Wholesale product retrieved successfully',
            data: product,
        };
    }

    /**
     * List all wholesale single products for authenticated seller
     *
     * GET /partners/ecommerce/products/wholesale-single
     *
     * Query params: status, search, categoryId, brandId, discountType,
     *               availability, page, limit, sortBy, sortOrder, startDate, endDate
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async listProducts(
        @Request() request: any,
        @Query() query: WholesaleSingleProductQueryDto,
    ): Promise<PaginatedWholesaleProductResponseDto> {
        const sellerId = request.user.id;
        return this.wholesaleSingleProductService.listProducts(sellerId, query);
    }

    // ============================================
    // FORM-DATA PARSING (same pattern as SingleProductController)
    // ============================================

    private parseFormDataBody(
        body: any,
    ): CreateWholesaleSingleProductDto | CreateWholesaleSingleProductDraftDto {
        const dto: any = {};

        // String fields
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
            'discountType', // wholesale-specific
        ];

        for (const field of stringFields) {
            if (body[field] !== undefined && body[field] !== '') {
                dto[field] = body[field];
            }
        }

        // Number fields
        const numberFields = [
            'stock',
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
                if (!isNaN(parsed)) dto[field] = parsed;
            }
        }

        // Boolean fields
        const booleanFields = [
            'availability',
            'isImported',
            'hasSizeGuide',
            'hasSellerSku',
        ];

        for (const field of booleanFields) {
            if (body[field] !== undefined) {
                dto[field] =
                    body[field] === true || body[field] === 'true' || body[field] === '1';
            }
        }

        // Array string fields
        const arrayStringFields = ['highlights', 'imageIds', 'searchKeywords'];
        for (const field of arrayStringFields) {
            if (body[field] !== undefined) {
                dto[field] = Array.isArray(body[field]) ? body[field] : [body[field]];
                dto[field] = dto[field].filter((v: string) => v !== '');
            }
        }

        // JSON fields
        const jsonFields = ['specifications', 'whatInBox', 'freeItems', 'priceTiers'];
        for (const field of jsonFields) {
            if (body[field] !== undefined && body[field] !== '') {
                try {
                    dto[field] =
                        typeof body[field] === 'string'
                            ? JSON.parse(body[field])
                            : body[field];
                } catch {
                    throw new BadRequestException(`Invalid JSON in ${field} field`);
                }
            }
        }

        return dto;
    }

    private async validateDto(dto: any, isDraft: boolean): Promise<void> {
        const dtoInstance = isDraft
            ? plainToInstance(CreateWholesaleSingleProductDraftDto, dto)
            : plainToInstance(CreateWholesaleSingleProductDto, dto);

        const errors = await validate(dtoInstance, {
            whitelist: true,
            forbidNonWhitelisted: false,
        });

        if (errors.length > 0) {
            const messages = errors.map((error) => {
                const constraints = error.constraints;
                return constraints
                    ? Object.values(constraints).join(', ')
                    : `Validation failed for ${error.property}`;
            });

            throw new BadRequestException({ message: 'Validation failed', errors: messages });
        }
    }
}
