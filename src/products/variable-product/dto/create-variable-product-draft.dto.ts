import {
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
    IsNotEmpty,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ConditionType, VideoType, WarrantyType, WarrantyUnit } from '@prisma/client';

// ============================================
// NESTED DTOs - Same as create but optional for draft
// ============================================

export class BoxItemDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(100, { message: 'Item name must not exceed 100 characters' })
    name?: string;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Quantity must be at least 1' })
    quantity?: number;
}

export class SpecificationDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(100, { message: 'Specification name must not exceed 100 characters' })
    name?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500, { message: 'Specification value must not exceed 500 characters' })
    value?: string;
}

export class VariantOptionImageDraftDto {
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid media file ID format (must be CUID)' })
    mediaFileId?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number = 0;

    @IsOptional()
    @IsBoolean()
    isPrimary?: boolean = false;
}

export class VariantOptionDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(20, { message: 'Option name must not exceed 20 characters' })
    @Transform(({ value }) => value?.trim())
    name?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8, { message: 'Maximum 8 images per option' })
    @ValidateNested({ each: true })
    @Type(() => VariantOptionImageDraftDto)
    images?: VariantOptionImageDraftDto[];

    @IsOptional()
    @IsEnum(VideoType, { message: 'videoType must be UPLOAD or YOUTUBE' })
    videoType?: VideoType;

    @IsOptional()
    @IsString()
    videoUrl?: string;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid media file ID format (must be CUID)' })
    videoFileId?: string;
}

export class VariantLevelDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(20, { message: 'Variant level name must not exceed 20 characters' })
    @Transform(({ value }) => value?.trim())
    name?: string;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Sort order must be at least 1' })
    @Max(3, { message: 'Sort order must not exceed 3' })
    sortOrder?: number;

    @IsOptional()
    @IsBoolean()
    hasImages?: boolean = false;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50, { message: 'Maximum 50 options per variant level' })
    @ValidateNested({ each: true })
    @Type(() => VariantOptionDraftDto)
    options?: VariantOptionDraftDto[];
}

/**
 * DTO for individual variant configuration (draft - optional fields)
 */
export class VariantConfigDraftDto {
    @IsOptional()
    @IsString()
    variantCombination?: string;

    @IsOptional()
    @IsBoolean()
    isEnabled?: boolean = true;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Price must be greater than 0' })
    price?: number;

    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean = false;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Offer price must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Offer price must be greater than 0' })
    offerPrice?: number;

    @IsOptional()
    @IsString()
    offerValidFrom?: string;

    @IsOptional()
    @IsString()
    offerValidTo?: string;

    @IsOptional()
    @IsInt()
    @Min(0, { message: 'Stock cannot be negative' })
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean = false;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Purchase limit must be at least 1' })
    purchaseLimit?: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    @IsOptional()
    @IsString()
    @MaxLength(50, { message: 'Seller SKU must not exceed 50 characters' })
    sellerSku?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 }, { message: 'Package weight must have maximum 3 decimal places' })
    @Min(0.001, { message: 'Package weight must be at least 0.001 kg' })
    @Max(1000, { message: 'Package weight must not exceed 1000 kg' })
    packageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package length must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package length must be greater than 0' })
    @Max(200, { message: 'Package length must not exceed 200 cm' })
    packageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package width must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package width must be greater than 0' })
    @Max(200, { message: 'Package width must not exceed 200 cm' })
    packageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Package height must have maximum 2 decimal places' })
    @Min(0.01, { message: 'Package height must be greater than 0' })
    @Max(200, { message: 'Package height must not exceed 200 cm' })
    packageHeight?: number;

}

// ============================================
// VARIANT INFO DRAFT DTO
// ============================================

export class VariantInfoDraftDto {
    @IsOptional()
    @IsString()
    variantCombination?: string;

    @IsOptional()
    @IsString()
    @MaxLength(200, { message: 'Custom title must not exceed 200 characters' })
    customTitle?: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'Maximum 10 highlights allowed' })
    @IsString({ each: true })
    customHighlights?: string[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => SpecificationDraftDto)
    customSpecifications?: SpecificationDraftDto[];

    @IsOptional()
    @IsString()
    customOverview?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDraftDto)
    customWhatInBox?: BoxItemDraftDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDraftDto)
    customFreeItems?: BoxItemDraftDto[];

    @IsOptional()
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    customWarrantyType?: WarrantyType;

    @IsOptional()
    @IsInt()
    @Min(1)
    customWarrantyPeriod?: number;

    @IsOptional()
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    customWarrantyUnit?: WarrantyUnit;

    @IsOptional()
    @IsString()
    customWarrantyPolicy?: string;
}

// ============================================
// MAIN DTO - Create Variable Product Draft
// ============================================

/**
 * DTO for creating a variable product draft
 *
 * All fields are optional for draft mode except title.
 * Allows sellers to save progress and complete later.
 */
export class CreateVariableProductDraftDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    /**
     * Product base title (required even for draft)
     * Minimum requirement for saving
     */
    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(10, { message: 'Product title must be at least 10 characters' })
    @MaxLength(140, { message: 'Product title must not exceed 140 characters' })
    @Transform(({ value }) => value?.trim())
    title: string;

    @IsOptional()
    @IsBoolean()
    changeTitleWithVariant?: boolean = false;

    /**
     * Category Level 3 ID (required for draft)
     */
    @IsNotEmpty({ message: 'Category is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id: string;

    @IsOptional()
    @IsString()
    brandId?: string;

    @IsOptional()
    @IsString()
    @MinLength(2, { message: 'Brand name must be at least 2 characters' })
    @MaxLength(50, { message: 'Brand name must not exceed 50 characters' })
    pendingBrandName?: string;

    @IsOptional()
    @IsEnum(ConditionType, { message: 'Invalid condition type' })
    condition?: ConditionType;

    // ============================================
    // VARIANT CONFIGURATION (Optional for draft)
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(3, { message: 'Maximum 3 variant levels allowed' })
    @ValidateNested({ each: true })
    @Type(() => VariantLevelDraftDto)
    variantLevels?: VariantLevelDraftDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000, { message: 'Maximum 1000 variant combinations allowed' })
    @ValidateNested({ each: true })
    @Type(() => VariantConfigDraftDto)
    variants?: VariantConfigDraftDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => VariantInfoDraftDto)
    variantInfo?: VariantInfoDraftDto[];

    // ============================================
    // DEFAULT VALUES FOR BULK EDIT
    // ============================================

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPrice?: number;

    @IsOptional()
    @IsBoolean()
    defaultHasOfferPrice?: boolean = false;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultOfferPrice?: number;

    @IsOptional()
    @IsString()
    defaultOfferValidFrom?: string;

    @IsOptional()
    @IsString()
    defaultOfferValidTo?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    defaultStock?: number;

    @IsOptional()
    @IsBoolean()
    defaultHasPurchaseLimit?: boolean = false;

    @IsOptional()
    @IsInt()
    @Min(1)
    defaultPurchaseLimit?: number;

    @IsOptional()
    @IsBoolean()
    defaultHasSellerSku?: boolean = false;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    defaultSellerSku?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    defaultPackageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPackageHeight?: number;

    // ============================================
    // MEDIA - VIDEO
    // ============================================

    @IsOptional()
    @IsEnum(VideoType, { message: 'Invalid video type. Must be YOUTUBE or UPLOAD' })
    videoType?: VideoType;

    @ValidateIf((o) => o.videoType === VideoType.YOUTUBE)
    @IsOptional()
    @IsString()
    @Matches(
        /^(https?:\/\/)?(www\.)?(youtube\.com\/(watch\?v=|embed\/|v\/)|youtu\.be\/)[\w-]{11}(\S*)?$/,
        { message: 'Invalid YouTube URL format' },
    )
    videoUrl?: string;

    @ValidateIf((o) => o.videoType === VideoType.UPLOAD)
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format (must be CUID)' })
    videoId?: string;

    // ============================================
    // MEDIA - SIZE GUIDE
    // ============================================

    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    // ============================================
    // MEDIA - PRODUCT IMAGES (optional for draft)
    // Used when NO variant level has hasImages=true.
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8, { message: 'Maximum 8 product images allowed' })
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid image ID format (must be CUID)' })
    imageIds?: string[];

    // ============================================
    // COMMON PRODUCT DETAILS (Optional for draft)
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10, { message: 'Maximum 10 product highlights allowed' })
    @IsString({ each: true })
    highlights?: string[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => SpecificationDraftDto)
    specifications?: SpecificationDraftDto[];

    @IsOptional()
    @IsString()
    @MaxLength(10000, { message: 'Product overview must not exceed 10,000 characters' })
    overview?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDraftDto)
    whatInBox?: BoxItemDraftDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDraftDto)
    freeItems?: BoxItemDraftDto[];

    // ============================================
    // PRICING & AVAILABILITY
    // ============================================

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    // ============================================
    // IMPORT INFORMATION
    // ============================================

    @IsOptional()
    @IsBoolean()
    isImported?: boolean = false;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format (must be CUID)' })
    importCountryId?: string;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Estimated shipping days must be at least 1 day' })
    @Max(30, { message: 'Estimated shipping days must not exceed 30 days' })
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION
    // ============================================

    @IsOptional()
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    warrantyType?: WarrantyType;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Warranty period must be at least 1' })
    warrantyPeriod?: number;

    @IsOptional()
    @IsEnum(WarrantyUnit, { message: 'Invalid warranty unit' })
    warrantyUnit?: WarrantyUnit;

    @IsOptional()
    @IsString()
    warrantyPolicy?: string;
}
