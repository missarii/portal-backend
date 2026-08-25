import {
    IsNotEmpty,
    IsOptional,
    IsString,
    MinLength,
    MaxLength,
    IsEnum,
    IsArray,
    ArrayMinSize,
    ArrayMaxSize,
    IsBoolean,
    IsInt,
    Min,
    Max,
    ValidateIf,
    IsNumber,
    ValidateNested,
    Matches,
    IsDate
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ConditionType, VideoType, WarrantyType, WarrantyUnit } from '@prisma/client';
import { BoxItemDto, SpecificationDto } from './create-single-product.dto';

/**
 * DTO for creating a single product as DRAFT
 *
 * This DTO has RELAXED validation rules compared to CreateSingleProductDto
 * because sellers may want to save incomplete products while working on them.
 *
 * Only the absolute minimum fields are required:
 * - Title (can be shorter - min 5 chars)
 * - Category (always required)
 * - At least 1 image (always required)
 *
 * All other fields are optional to allow sellers to save their progress.
 */
export class CreateSingleProductDraftDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    /**
     * Product title (required, but shorter min length for draft)
     * - Minimum 5 characters for draft (vs 10 for publish)
     * - Maximum 200 characters
     * @example "Samsung Galaxy S25"
     */
    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(5, { message: 'Product title must be at least 5 characters' })
    @MaxLength(200, { message: 'Product title must not exceed 200 characters' })
    @Transform(({ value }) => value?.trim())
    title: string;

    /**
     * Category Level 3 ID (leaf node - always required even for draft)
     * Must be a valid leaf-level category
     * @example "clx3def456ghi789jkl012mn"
     */
    @IsNotEmpty({ message: 'Category is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id: string;

    /**
     * Brand ID (optional for draft)
     */
    @IsOptional()
    @IsString()
    brandId?: string;

    /**
     * New brand name (optional for draft)
     * @example "OnePlus"
     */
    @IsOptional()
    @IsString()
    @MinLength(2, { message: 'Brand name must be at least 2 characters' })
    @MaxLength(50, { message: 'Brand name must not exceed 50 characters' })
    pendingBrandName?: string;

    /**
     * Item condition (required for draft)
     */
    @IsNotEmpty({ message: 'Item condition is required' })
    @IsEnum(ConditionType, { message: 'Invalid condition type' })
    condition: ConditionType;

    // ============================================
    // MEDIA - IMAGES
    // ============================================

    /**
     * Image IDs from Media Center (CUID format)
     * Images must be from seller's media center
     * First image will be the primary image
     * Required: at least 1 image even for draft
     * @example ["clx1abc123def456ghi789jkl", "clx2abc123def456ghi789jkl"]
     */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8, { message: 'Maximum 8 product images allowed' })
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid image ID format (must be CUID)' })
    imageIds?: string[];

    // ============================================
    // MEDIA - VIDEO
    // ============================================

    /**
     * Video type (optional)
     * YOUTUBE: Use videoUrl field with YouTube URL
     * UPLOAD: Use video file upload or videoId from media center
     */
    @IsOptional()
    @IsEnum(VideoType, { message: 'Invalid video type. Must be YOUTUBE or UPLOAD' })
    videoType?: VideoType;

    /**
     * YouTube video URL (required when videoType is YOUTUBE)
     * Must be a valid YouTube URL format
     * @example "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
     * @example "https://youtu.be/dQw4w9WgXcQ"
     */
    @IsOptional()
    @IsString()
    @Matches(
        /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]{11}(\S*)?$/,
        { message: 'Invalid YouTube URL format' },
    )
    videoUrl?: string;

    /**
     * Video ID from Media Center (CUID format)
     * Use this when videoType=UPLOAD to select an existing video from media center
     * Alternative to uploading a new video file
     * @example "clx1abc123def456ghi789jkl"
     */
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format (must be CUID)' })
    videoId?: string;

    // Note: For videoType=UPLOAD, either provide videoId OR upload video file via 'video' field in multipart/form-data

    // ============================================
    // MEDIA - SIZE GUIDE
    // ============================================

    /**
     * Has size guide flag
     * If true, a size guide image must be uploaded (for publish)
     * For draft, image is optional even if this is true
     */
    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    // Note: Size guide image is handled via 'sizeGuideImage' field in multipart/form-data

    // ============================================
    // PRODUCT DETAILS - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Product highlights (optional for draft, but if provided must follow rules)
     */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 product highlight is required' })
    @ArrayMaxSize(10, { message: 'Maximum 10 product highlights allowed' })
    @IsString({ each: true })
    @MinLength(10, { each: true, message: 'Each highlight must be at least 10 characters' })
    @MaxLength(100, { each: true, message: 'Each highlight must not exceed 100 characters' })
    highlights?: string[];

    /**
     * Product specifications (optional for draft)
     */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 product specification is required' })
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    specifications?: SpecificationDto[];

    /**
     * Product overview (optional for draft, but if provided min 1 char)
     */
    @IsOptional()
    @IsString()
    @MinLength(1, { message: 'Product overview must be at least 1 character' })
    @MaxLength(10000, { message: 'Product overview must not exceed 10,000 characters' })
    overview?: string;

    /**
     * What's in the box (optional)
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    whatInBox?: BoxItemDto[];

    /**
     * Free items (optional)
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    freeItems?: BoxItemDto[];


    // ============================================
    // PRICING & AVAILABILITY - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Availability (optional for draft)
     */
    @IsOptional()
    @IsBoolean()
    availability?: boolean;

    /**
     * Regular price (optional for draft)
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Price must be greater than 0' })
    price?: number;

    /**
     * Has offer price toggle (optional for draft)
     * If true, offer price fields become required
     */
    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean;

    /**
     * Offer price (required when hasOfferPrice is true)
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer price is required when hasOfferPrice is true' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Offer price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Offer price must be greater than 0' })
    offerPrice?: number;

    /**
     * Offer valid from date (required when hasOfferPrice is true)
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer valid from date is required when hasOfferPrice is true' })
    @IsDate({ message: 'Offer valid from date must be a valid date' })
    offerValidFrom?: string;

    /**
     * Offer valid to date (required when hasOfferPrice is true)
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer valid to date is required when hasOfferPrice is true' })
    @IsDate({ message: 'Offer valid to date must be a valid date' })
    offerValidTo?: string;

    /**
     * Stock quantity (optional for draft)
     */
    @IsOptional()
    @IsInt()
    @Min(0, { message: 'Stock cannot be negative' })
    stock?: number;

    /**
     * Low stock threshold (optional for draft)
     */
    @IsOptional()
    @IsInt()
    @Min(0, { message: 'Low stock threshold cannot be negative' })
    lowStockThreshold?: number;

    /**
     * Has purchase limit toggle (optional for draft)
     * If true, purchase limit field becomes required
     */
    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean;

    /**
     * Purchase limit (required when hasPurchaseLimit is true)
     */
    @ValidateIf((o) => o.hasPurchaseLimit === true)
    @IsNotEmpty({ message: 'Purchase limit is required when hasPurchaseLimit is true' })
    @IsInt()
    @Min(1, { message: 'Purchase limit must be at least 1' })
    purchaseLimit?: number;

    // ============================================
    // LOGISTICS - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Has seller SKU toggle (optional for draft)
     * If true, seller SKU field becomes required
     */
    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean;

    /**
     * Seller SKU (required when hasSellerSku is true)
     */
    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
    @IsString()
    @MaxLength(50, { message: 'Seller SKU must not exceed 50 characters' })
    sellerSku?: string;

    /**
     * Package weight (optional for draft)
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Package weight must have maximum 3 decimal places' })
    @Min(0.001, { message: 'Package weight must be at least 0.001 kg' })
    @Max(1000, { message: 'Package weight must not exceed 1000 kg' })
    packageWeight?: number;

    /**
     * Package length (optional for draft)
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package length must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package length must be greater than 0' })
    @Max(200, { message: 'Package length must not exceed 200 cm' })
    packageLength?: number;

    /**
     * Package width (optional for draft)
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package width must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package width must be greater than 0' })
    @Max(200, { message: 'Package width must not exceed 200 cm' })
    packageWidth?: number;

    /**
     * Package height (optional for draft)
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package height must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package height must be greater than 0' })
    @Max(200, { message: 'Package height must not exceed 200 cm' })
    packageHeight?: number;

    // ============================================
    // IMPORT INFORMATION - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Is this product imported? (optional for draft)
     */
    @IsOptional()
    @IsBoolean()
    isImported?: boolean;

    /**
     * Country of import (optional for draft)
     * Must be a valid Country CUID from master data
     * @example "clx5def456ghi789jkl012mn"
     */
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format (must be CUID)' })
    importCountryId?: string;

    /**
     * Estimated shipping days (optional for draft)
     */
    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Estimated shipping days must be at least 1 day' })
    @Max(30, { message: 'Estimated shipping days must not exceed 30 days' })
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Warranty type (optional for draft)
     */
    @IsOptional()
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    warrantyType?: WarrantyType;

    /**
     * Warranty period (optional for draft)
     */
    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Warranty period must be at least 1' })
    warrantyPeriod?: number;

    /**
     * Warranty unit (optional for draft)
     */
    @IsOptional()
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    warrantyUnit?: WarrantyUnit;

    /**
     * Warranty policy (optional for draft, min 1 char)
     */
    @IsOptional()
    @IsString()
    @MinLength(1, { message: 'Warranty policy must be at least 1 character' })
    warrantyPolicy?: string;

    // ============================================
    // SEO - ALL OPTIONAL FOR DRAFT
    // ============================================

    /**
     * Meta title (optional)
     */
    @IsOptional()
    @IsString()
    @MaxLength(60, { message: 'Meta title must not exceed 60 characters' })
    metaTitle?: string;

    /**
     * Meta description (optional)
     */
    @IsOptional()
    @IsString()
    @MaxLength(160, { message: 'Meta description must not exceed 160 characters' })
    metaDescription?: string;

    /**
     * Search keywords (optional)
     */
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    searchKeywords?: string[];
}