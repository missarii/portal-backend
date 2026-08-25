import {
    IsNotEmpty,
    IsString,
    MinLength,
    MaxLength,
    IsEnum,
    IsOptional,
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

/**
 * DTO for What's in the Box item
 */
export class BoxItemDto {
    @IsNotEmpty({ message: 'Item name is required' })
    @IsString()
    @MaxLength(100, { message: 'Item name must not exceed 100 characters' })
    name: string;

    @IsNotEmpty({ message: 'Quantity is required' })
    @IsInt()
    @Min(1, { message: 'Quantity must be at least 1' })
    quantity: number;
}

/**
 * DTO for Product Specification
 */
export class SpecificationDto {
    @IsNotEmpty({ message: 'Specification name is required' })
    @IsString()
    @MaxLength(100, { message: 'Specification name must not exceed 100 characters' })
    name: string;

    @IsNotEmpty({ message: 'Specification value is required' })
    @IsString()
    @MaxLength(500, { message: 'Specification value must not exceed 500 characters' })
    value: string;
}

/**
 * DTO for creating a single product (Save as Draft or Publish)
 *
 * This DTO handles all product information collection:
 * - Basic Information (title, category, brand, condition)
 * - Media (images from media center, optional video)
 * - Product Details (highlights, specifications, overview, what's in box, free items)
 * - Pricing & Availability (price, offer price, stock)
 * - Logistics (SKU, package dimensions & weight)
 * - Import Information (optional)
 * - Warranty Information
 */
export class CreateSingleProductDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    /**
     * Product title (required)
     * - Minimum 10 characters
     * - Maximum 200 characters
     * @example "Samsung Galaxy S25 Ultra 5G Dual SIM 256GB 12GB RAM - Titanium Gray"
     */
    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(10, { message: 'Product title must be at least 10 characters' })
    @MaxLength(200, { message: 'Product title must not exceed 200 characters' })
    @Transform(({ value }) => value?.trim())
    title: string;

    /**
     * Category Level 3 ID (leaf node - required)
     * Must be a valid leaf-level category
     * @example "clx3def456ghi789jkl012mn"
     */
    @IsNotEmpty({ message: 'Category is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id: string;

    /**
     * Brand ID or new brand name
     * - If existing brand: provide brandId
     * - If new brand: provide pendingBrandName
     * At least one must be provided
     */
    @IsOptional()
    @IsString()
    brandId?: string;

    /**
     * New brand name (if brand doesn't exist)
     * Will be submitted for admin approval
     * @example "OnePlus"
     */
    @IsOptional()
    @IsString()
    @MinLength(2, { message: 'Brand name must be at least 2 characters' })
    @MaxLength(50, { message: 'Brand name must not exceed 50 characters' })
    pendingBrandName?: string;

    /**
     * Item condition (required)
     * @example "NEW"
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
     * Combined with direct uploads, total must be 1-8 images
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
    @ValidateIf((o) => o.videoType === VideoType.UPLOAD)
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
     * If true, a size guide image must be uploaded
     */
    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    // Note: For hasSizeGuide=true, size guide image is handled via 'sizeGuideImage' field in multipart/form-data

    // ============================================
    // PRODUCT DETAILS
    // ============================================

    /**
     * Product highlights (required: 1-10 highlights)
     * Each highlight: 10-100 characters
     * @example ["6.7-inch AMOLED display with 120Hz refresh rate", "Triple camera system with 108MP main sensor"]
     */
    @IsNotEmpty({ message: 'At least one product highlight is required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 product highlight is required' })
    @ArrayMaxSize(10, { message: 'Maximum 10 product highlights allowed' })
    @IsString({ each: true })
    @MinLength(10, { each: true, message: 'Each highlight must be at least 10 characters' })
    @MaxLength(100, { each: true, message: 'Each highlight must not exceed 100 characters' })
    highlights: string[];

    /**
     * Product specifications (required: minimum 1)
     * @example [{ name: "Screen Size", value: "6.7 inches" }, { name: "RAM", value: "8GB" }]
     */
    @IsNotEmpty({ message: 'At least one product specification is required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 product specification is required' })
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    specifications: SpecificationDto[];

    /**
     * Product overview (required)
     * Rich text content in JSON format (Quill Delta format)
     * Minimum 50 characters, Maximum 10,000 characters
     * @example "This is a detailed product description..."
     */
    @IsNotEmpty({ message: 'Product overview is required' })
    @IsString()
    @MinLength(1, { message: 'Product overview must be at least 1 character' })
    @MaxLength(10000, { message: 'Product overview must not exceed 10,000 characters' })
    overview: string;

    /**
     * What's in the box (optional)
     * List of items included in the package
     * @example [{ name: "Smartphone", quantity: 1 }, { name: "USB-C Cable", quantity: 1 }]
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    whatInBox?: BoxItemDto[];

    /**
     * Free items (optional)
     * Promotional items included at no cost
     * @example [{ name: "Phone Case", quantity: 1 }]
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    freeItems?: BoxItemDto[];

    /**
     * Size guide image URL (optional)
     * URL from media center for size chart
     */
    @IsOptional()
    @IsString()
    sizeGuideUrl?: string;

    // ============================================
    // PRICING & AVAILABILITY
    // ============================================

    /**
     * Availability toggle (default: true)
     * If false, product will be listed but not purchasable
     */
    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    /**
     * Regular price (required when availability is true)
     * Positive number with max 2 decimal places
     * @example 125000.99
     */
    @ValidateIf((o) => o.availability !== false)
    @IsNotEmpty({ message: 'Price is required when product is available' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Price must be greater than 0' })
    price?: number;

    /**
     * Has offer price toggle (default: false)
     * If true, offer price fields become required
     */
    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean = false;

    /**
     * Offer price (required when hasOfferPrice is true)
     * Must be less than regular price
     * @example 119999.99
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer price is required when hasOfferPrice is true' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Offer price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Offer price must be greater than 0' })
    offerPrice?: number;

    /**
     * Offer valid from date (required when hasOfferPrice is true)
     * @example "2025-01-01T00:00:00.000Z"
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer valid from date is required when hasOfferPrice is true' })
    @IsDate()
    offerValidFrom?: string;

    /**
     * Offer valid to date (required when hasOfferPrice is true)
     * @example "2025-12-31T23:59:59.999Z"
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer valid to date is required when hasOfferPrice is true' })
    @IsDate()
    offerValidTo?: string;

    /**
     * Stock quantity (required when availability is true)
     * Minimum 1 unit
     * @example 100
     */
    @ValidateIf((o) => o.availability !== false)
    @IsNotEmpty({ message: 'Stock is required when product is available' })
    @IsInt()
    @Min(1, { message: 'Stock must be at least 1 unit' })
    stock?: number;

    /**
     * Has purchase limit toggle (default: false)
     * If true, purchase limit field becomes required
     */
    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean = false;

    /**
     * Purchase limit (required when hasPurchaseLimit is true)
     * Maximum units per order
     * @example 5
     */
    @ValidateIf((o) => o.hasPurchaseLimit === true)
    @IsNotEmpty({ message: 'Purchase limit is required when hasPurchaseLimit is true' })
    @IsInt()
    @Min(1, { message: 'Purchase limit must be at least 1' })
    purchaseLimit?: number;

    // ============================================
    // LOGISTICS
    // ============================================

    /**
     * Has seller SKU toggle (default: false)
     * If true, seller SKU field becomes required
     */
    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    /**
     * Seller SKU (required when hasSellerSku is true)
     * Stock Keeping Unit for seller's inventory system
     * Maximum 50 characters
     * @example "SAM-S25U-256-TIG"
     */
    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
    @IsString()
    @MaxLength(50, { message: 'Seller SKU must not exceed 50 characters' })
    sellerSku?: string;

    /**
     * Package weight (required)
     * Weight in kilograms (kg)
     * Minimum 0.001 kg (1 gram)
     * @example 0.250
     */
    @IsNotEmpty({ message: 'Package weight is required' })
    @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Package weight must have maximum 3 decimal places' })
    @Min(0.001, { message: 'Package weight must be at least 0.001 kg' })
    @Max(1000, { message: 'Package weight must not exceed 1000 kg' })
    packageWeight: number;

    /**
     * Package length (required)
     * Length in centimeters (cm)
     * @example 15.5
     */
    @IsNotEmpty({ message: 'Package length is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package length must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package length must be greater than 0' })
    @Max(200, { message: 'Package length must not exceed 200 cm' })
    packageLength: number;

    /**
     * Package width (required)
     * Width in centimeters (cm)
     * @example 8.0
     */
    @IsNotEmpty({ message: 'Package width is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package width must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package width must be greater than 0' })
    @Max(200, { message: 'Package width must not exceed 200 cm' })
    packageWidth: number;

    /**
     * Package height (required)
     * Height in centimeters (cm)
     * @example 1.0
     */
    @IsNotEmpty({ message: 'Package height is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package height must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package height must be greater than 0' })
    @Max(200, { message: 'Package height must not exceed 200 cm' })
    packageHeight: number;

    // ============================================
    // IMPORT INFORMATION
    // ============================================

    /**
     * Is this product imported? (default: false)
     */
    @IsOptional()
    @IsBoolean()
    isImported?: boolean = false;

    /**
     * Country of import (required if isImported is true)
     * Must be a valid Country CUID from master data
     * @example "clx5def456ghi789jkl012mn"
     */
    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Import country is required when product is imported' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format (must be CUID)' })
    importCountryId?: string;

    /**
     * Estimated shipping days (required if isImported is true)
     * 1-30 days
     * @example 15
     */
    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Estimated shipping days is required when product is imported' })
    @IsInt()
    @Min(1, { message: 'Estimated shipping days must be at least 1 day' })
    @Max(30, { message: 'Estimated shipping days must not exceed 30 days' })
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION
    // ============================================

    /**
     * Warranty type (required)
     * @example "SELLER_WARRANTY"
     */
    @IsNotEmpty({ message: 'Warranty type is required' })
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    warrantyType: WarrantyType;

    /**
     * Warranty period (required if warranty type is not NO_WARRANTY)
     * Duration number
     * @example 12
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty period is required' })
    @IsInt()
    @Min(1, { message: 'Warranty period must be at least 1' })
    warrantyPeriod?: number;

    /**
     * Warranty unit (required if warranty type is not NO_WARRANTY)
     * @example "MONTHS"
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty unit is required' })
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    warrantyUnit?: WarrantyUnit;

    /**
     * Warranty policy (required if warranty type is not NO_WARRANTY)
     * Rich text content in JSON format (Quill Delta format)
     * Minimum 1 character
     * @example "This product comes with a 12-month warranty..."
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty policy is required' })
    @IsString()
    @MinLength(1, { message: 'Warranty policy must be at least 1 character' })
    warrantyPolicy?: string;
}