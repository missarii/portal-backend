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
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ConditionType, VideoType, WarrantyType, WarrantyUnit } from '@prisma/client';

// ============================================
// NESTED DTOs - Variant Configuration
// ============================================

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
 * DTO for Variant Option Image
 */
export class VariantOptionImageDto {
    @IsNotEmpty({ message: 'Media file ID is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid media file ID format (must be CUID)' })
    mediaFileId: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number = 0;

    @IsOptional()
    @IsBoolean()
    isPrimary?: boolean = false;
}

/**
 * DTO for Variant Option (e.g., "Red", "Blue", "Small", "Large")
 */
export class VariantOptionDto {
    @IsNotEmpty({ message: 'Option name is required' })
    @IsString()
    @MaxLength(20, { message: 'Option name must not exceed 20 characters' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number;

    /**
     * Images selected from Media Center for this option (max 8 total including direct uploads)
     * Only valid if parent level has hasImages=true
     */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8, { message: 'Maximum 8 images per option' })
    @ValidateNested({ each: true })
    @Type(() => VariantOptionImageDto)
    images?: VariantOptionImageDto[];

    /**
     * Video for this option
     * - UPLOAD: provide videoFileId (from media center) OR upload via optionVideo_{levelIndex}_{optionIndex} file field
     * - YOUTUBE: provide videoUrl
     */
    @IsOptional()
    @IsEnum(VideoType, { message: 'videoType must be UPLOAD or YOUTUBE' })
    videoType?: VideoType;

    @IsOptional()
    @IsString()
    videoUrl?: string;

    /**
     * MediaFile ID for video already uploaded to media center (when videoType=UPLOAD)
     * Alternative: upload directly via optionVideo_{levelIndex}_{optionIndex} file field
     */
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid media file ID format (must be CUID)' })
    videoFileId?: string;
}

/**
 * DTO for Variant Level (e.g., "Color", "Size", "Material")
 */
export class VariantLevelDto {
    @IsNotEmpty({ message: 'Variant level name is required' })
    @IsString()
    @MaxLength(20, { message: 'Variant level name must not exceed 20 characters' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @IsNotEmpty({ message: 'Sort order is required' })
    @IsInt()
    @Min(1, { message: 'Sort order must be at least 1' })
    @Max(3, { message: 'Sort order must not exceed 3' })
    sortOrder: number;

    /**
     * Whether this level has images attached to its options
     * Only ONE level can have images
     */
    @IsOptional()
    @IsBoolean()
    hasImages?: boolean = false;

    /**
     * Options for this level (minimum 2 required)
     */
    @IsNotEmpty({ message: 'Variant options are required' })
    @IsArray()
    @ArrayMinSize(2, { message: 'At least 2 options are required per variant level' })
    @ArrayMaxSize(50, { message: 'Maximum 50 options per variant level' })
    @ValidateNested({ each: true })
    @Type(() => VariantOptionDto)
    options: VariantOptionDto[];
}

/**
 * DTO for individual variant pricing & stock configuration
 * Represents a single variant combination (e.g., "Red-Small-Cotton")
 */
export class VariantConfigDto {
    /**
     * Combination key to identify the variant
     * Format: "option1Name|option2Name|option3Name"
     * @example "Red|Small|Cotton" or "Blue|Large" for 2-level products
     */
    @IsNotEmpty({ message: 'Variant combination is required' })
    @IsString()
    variantCombination: string;

    /**
     * Whether this variant is enabled
     */
    @IsOptional()
    @IsBoolean()
    isEnabled?: boolean = true;

    /**
     * Price for this variant
     */
    @IsNotEmpty({ message: 'Price is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Price must be greater than 0' })
    price: number;

    /**
     * Whether this variant has an offer/discounted price
     */
    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean = false;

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
    @IsString()
    offerValidFrom?: string;

    /**
     * Offer valid to date (required when hasOfferPrice is true)
     */
    @ValidateIf((o) => o.hasOfferPrice === true)
    @IsNotEmpty({ message: 'Offer valid to date is required when hasOfferPrice is true' })
    @IsString()
    offerValidTo?: string;

    /**
     * Stock for this variant
     */
    @IsNotEmpty({ message: 'Stock is required' })
    @IsInt()
    @Min(0, { message: 'Stock cannot be negative' })
    stock: number;

    /**
     * Whether this variant has a purchase limit
     */
    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean = false;

    /**
     * Purchase limit (required when hasPurchaseLimit is true)
     */
    @ValidateIf((o) => o.hasPurchaseLimit === true)
    @IsNotEmpty({ message: 'Purchase limit is required when hasPurchaseLimit is true' })
    @IsInt()
    @Min(1, { message: 'Purchase limit must be at least 1' })
    purchaseLimit?: number;

    /**
     * Whether this variant has a seller SKU
     */
    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    /**
     * Seller SKU (required when hasSellerSku is true)
     */
    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
    @IsString()
    @MaxLength(50, { message: 'Seller SKU must not exceed 50 characters' })
    sellerSku?: string;

    /**
     * Package weight for this variant (kg)
     */
    @IsNotEmpty({ message: 'Package weight is required' })
    @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Package weight must have maximum 3 decimal places' })
    @Min(0.001, { message: 'Package weight must be at least 0.001 kg' })
    @Max(1000, { message: 'Package weight must not exceed 1000 kg' })
    packageWeight: number;

    /**
     * Package length for this variant (cm)
     */
    @IsNotEmpty({ message: 'Package length is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package length must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package length must be greater than 0' })
    @Max(200, { message: 'Package length must not exceed 200 cm' })
    packageLength: number;

    /**
     * Package width for this variant (cm)
     */
    @IsNotEmpty({ message: 'Package width is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package width must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package width must be greater than 0' })
    @Max(200, { message: 'Package width must not exceed 200 cm' })
    packageWidth: number;

    /**
     * Package height for this variant (cm)
     */
    @IsNotEmpty({ message: 'Package height is required' })
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package height must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package height must be greater than 0' })
    @Max(200, { message: 'Package height must not exceed 200 cm' })
    packageHeight: number;

}

// ============================================
// VARIANT INFO DTO - Per-variant content overrides
// Submitted separately via the `variantInfo` JSON field.
// Each entry uses `variantCombination` to match its variant.
// ============================================

/**
 * DTO for per-variant content overrides (highlights, specs, warranty, etc.)
 * Submitted as a separate `variantInfo` JSON array in the form data.
 * Only include entries for variants that need custom content.
 */
export class VariantInfoDto {
    /**
     * Identifies which variant this info belongs to.
     * Must match a `variantCombination` value in the `variants` array.
     */
    @IsNotEmpty({ message: 'variantCombination is required' })
    @IsString()
    variantCombination: string;

    /**
     * Custom title for this variant (overrides auto-generated title)
     */
    @IsOptional()
    @IsString()
    @MinLength(10, { message: 'Custom title must be at least 10 characters' })
    @MaxLength(200, { message: 'Custom title must not exceed 200 characters' })
    customTitle?: string;

    /**
     * Custom highlights for this variant (overrides common info)
     */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 highlight required if provided' })
    @ArrayMaxSize(10, { message: 'Maximum 10 highlights allowed' })
    @IsString({ each: true })
    @MinLength(10, { each: true, message: 'Each highlight must be at least 10 characters' })
    @MaxLength(100, { each: true, message: 'Each highlight must not exceed 100 characters' })
    customHighlights?: string[];

    /**
     * Custom specifications for this variant
     */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 specification required if provided' })
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    customSpecifications?: SpecificationDto[];

    /**
     * Custom overview for this variant
     */
    @IsOptional()
    @IsString()
    @MinLength(50, { message: 'Custom overview must be at least 50 characters' })
    @MaxLength(10000, { message: 'Custom overview must not exceed 10,000 characters' })
    customOverview?: string;

    /**
     * Custom what's in the box for this variant
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    customWhatInBox?: BoxItemDto[];

    /**
     * Custom free items for this variant
     */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    customFreeItems?: BoxItemDto[];

    /**
     * Custom warranty type for this variant
     */
    @IsOptional()
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    customWarrantyType?: WarrantyType;

    /**
     * Custom warranty period for this variant
     */
    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Warranty period must be at least 1' })
    customWarrantyPeriod?: number;

    /**
     * Custom warranty unit for this variant
     */
    @IsOptional()
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    customWarrantyUnit?: WarrantyUnit;

    /**
     * Custom warranty policy for this variant
     */
    @IsOptional()
    @IsString()
    @MinLength(50, { message: 'Warranty policy must be at least 50 characters' })
    customWarrantyPolicy?: string;
}

// ============================================
// MAIN DTO - Create Variable Product
// ============================================

/**
 * DTO for creating a variable product (Publish)
 *
 * Variable products have multiple variants based on attributes like:
 * - Color (Red, Blue, Black)
 * - Size (Small, Medium, Large)
 * - Material (Cotton, Polyester)
 *
 * Each combination (e.g., Red-Small-Cotton) is a separate variant
 * with its own price, stock, SKU, and optionally customized info.
 */
export class CreateVariableProductDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    /**
     * Product base title (required)
     * This is the foundation for all variant titles
     * - Minimum 10 characters
     * - Maximum 140 characters
     * @example "Nike Air Max Running Shoes"
     */
    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(10, { message: 'Product title must be at least 10 characters' })
    @MaxLength(140, { message: 'Product title must not exceed 140 characters' })
    @Transform(({ value }) => value?.trim())
    title: string;

    /**
     * Whether to append variant option names to the base title
     * If true: "Nike Air Max - Red - Size 10"
     * If false: "Nike Air Max" (variant shown as options)
     */
    @IsOptional()
    @IsBoolean()
    changeTitleWithVariant?: boolean = false;

    /**
     * Category Level 3 ID (leaf node - required)
     */
    @IsNotEmpty({ message: 'Category is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id: string;

    /**
     * Brand ID (existing brand)
     */
    @IsOptional()
    @IsString()
    brandId?: string;

    /**
     * New brand name (if brand doesn't exist)
     */
    @IsOptional()
    @IsString()
    @MinLength(2, { message: 'Brand name must be at least 2 characters' })
    @MaxLength(50, { message: 'Brand name must not exceed 50 characters' })
    pendingBrandName?: string;

    /**
     * Item condition (required)
     */
    @IsNotEmpty({ message: 'Item condition is required' })
    @IsEnum(ConditionType, { message: 'Invalid condition type' })
    condition: ConditionType;

    // ============================================
    // VARIANT CONFIGURATION
    // ============================================

    /**
     * Variant levels configuration (1-3 levels required)
     * Each level defines an attribute (Color, Size, Material)
     * @example [
     *   { name: "Color", sortOrder: 1, hasImages: true, options: [{ name: "Red" }, { name: "Blue" }] },
     *   { name: "Size", sortOrder: 2, options: [{ name: "Small" }, { name: "Large" }] }
     * ]
     */
    @IsNotEmpty({ message: 'Variant levels are required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 variant level is required' })
    @ArrayMaxSize(3, { message: 'Maximum 3 variant levels allowed' })
    @ValidateNested({ each: true })
    @Type(() => VariantLevelDto)
    variantLevels: VariantLevelDto[];

    /**
     * Individual variant configurations — pricing, stock, and package dimensions only.
     * Each entry defines a variant combination (e.g. "Red|S") with its price, stock, SKU, and dimensions.
     */
    @IsNotEmpty({ message: 'Variant configurations are required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 variant configuration is required' })
    @ArrayMaxSize(1000, { message: 'Maximum 1000 variant combinations allowed' })
    @ValidateNested({ each: true })
    @Type(() => VariantConfigDto)
    variants: VariantConfigDto[];

    /**
     * Per-variant content overrides — highlights, specs, overview, warranty, etc.
     * Optional. Only include entries for variants that need custom content.
     * Each entry must have a `variantCombination` matching one in `variants[]`.
     */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000, { message: 'Maximum 1000 variant info entries allowed' })
    @ValidateNested({ each: true })
    @Type(() => VariantInfoDto)
    variantInfo?: VariantInfoDto[];

    // ============================================
    // DEFAULT VALUES FOR BULK EDIT
    // ============================================

    /**
     * Default price for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPrice?: number;

    /**
     * Default has offer price toggle for bulk edit
     */
    @IsOptional()
    @IsBoolean()
    defaultHasOfferPrice?: boolean = false;

    /**
     * Default offer price for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultOfferPrice?: number;

    /**
     * Default offer valid from for bulk edit
     */
    @IsOptional()
    @IsString()
    defaultOfferValidFrom?: string;

    /**
     * Default offer valid to for bulk edit
     */
    @IsOptional()
    @IsString()
    defaultOfferValidTo?: string;

    /**
     * Default stock for bulk edit
     */
    @IsOptional()
    @IsInt()
    @Min(0)
    defaultStock?: number;

    /**
     * Default has purchase limit toggle for bulk edit
     */
    @IsOptional()
    @IsBoolean()
    defaultHasPurchaseLimit?: boolean = false;

    /**
     * Default purchase limit for bulk edit
     */
    @IsOptional()
    @IsInt()
    @Min(1)
    defaultPurchaseLimit?: number;

    /**
     * Default has seller SKU toggle for bulk edit
     */
    @IsOptional()
    @IsBoolean()
    defaultHasSellerSku?: boolean = false;

    /**
     * Default seller SKU for bulk edit
     */
    @IsOptional()
    @IsString()
    @MaxLength(50, { message: 'Default seller SKU must not exceed 50 characters' })
    defaultSellerSku?: string;

    /**
     * Default package weight for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    defaultPackageWeight?: number;

    /**
     * Default package length for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageLength?: number;

    /**
     * Default package width for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageWidth?: number;

    /**
     * Default package height for bulk edit
     */
    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageHeight?: number;

    // ============================================
    // MEDIA - VIDEO
    // ============================================

    /**
     * Video type (optional)
     */
    @IsOptional()
    @IsEnum(VideoType, { message: 'Invalid video type. Must be YOUTUBE or UPLOAD' })
    videoType?: VideoType;

    /**
     * YouTube video URL
     */
    @IsOptional()
    @IsString()
    @Matches(
        /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]{11}(\S*)?$/,
        { message: 'Invalid YouTube URL format' },
    )
    videoUrl?: string;

    /**
     * Video ID from Media Center
     */
    @ValidateIf((o) => o.videoType === VideoType.UPLOAD)
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format (must be CUID)' })
    videoId?: string;

    // ============================================
    // MEDIA - SIZE GUIDE
    // ============================================

    /**
     * Has size guide flag
     */
    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    // ============================================
    // MEDIA - PRODUCT IMAGES
    // Used when NO variant level has hasImages=true.
    // Behaves like single-product images (up to 8, first is primary).
    // Can be combined with direct `images` file uploads (both merged, max 8).
    // ============================================

    /**
     * Image IDs from Media Center to use as product images.
     * Only relevant when all variant levels have hasImages=false.
     */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8, { message: 'Maximum 8 product images allowed' })
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid image ID format (must be CUID)' })
    imageIds?: string[];

    // ============================================
    // COMMON PRODUCT DETAILS (applies to all variants)
    // ============================================

    /**
     * Product highlights (required: 1-10 highlights)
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
     * Product specifications (required)
     */
    @IsNotEmpty({ message: 'At least one product specification is required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 product specification is required' })
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    specifications: SpecificationDto[];

    /**
     * Product overview (required)
     */
    @IsNotEmpty({ message: 'Product overview is required' })
    @IsString()
    @MinLength(50, { message: 'Product overview must be at least 50 characters' })
    @MaxLength(10000, { message: 'Product overview must not exceed 10,000 characters' })
    overview: string;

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
    // PRICING & AVAILABILITY
    // ============================================

    /**
     * Availability toggle (default: true)
     */
    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    // ============================================
    // IMPORT INFORMATION
    // ============================================

    /**
     * Is this product imported?
     */
    @IsOptional()
    @IsBoolean()
    isImported?: boolean = false;

    /**
     * Country of import
     */
    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Import country is required when product is imported' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format (must be CUID)' })
    importCountryId?: string;

    /**
     * Estimated shipping days
     */
    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Estimated shipping days is required when product is imported' })
    @IsInt()
    @Min(1, { message: 'Estimated shipping days must be at least 1 day' })
    @Max(30, { message: 'Estimated shipping days must not exceed 30 days' })
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION (Common for all variants)
    // ============================================

    /**
     * Warranty type (required)
     */
    @IsNotEmpty({ message: 'Warranty type is required' })
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    warrantyType: WarrantyType;

    /**
     * Warranty period
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty period is required' })
    @IsInt()
    @Min(1, { message: 'Warranty period must be at least 1' })
    warrantyPeriod?: number;

    /**
     * Warranty unit
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty unit is required' })
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    warrantyUnit?: WarrantyUnit;

    /**
     * Warranty policy
     */
    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty policy is required' })
    @IsString()
    @MinLength(50, { message: 'Warranty policy must be at least 50 characters' })
    warrantyPolicy?: string;
}
