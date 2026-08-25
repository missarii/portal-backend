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
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ConditionType, VideoType, WarrantyType, WarrantyUnit } from '@prisma/client';
import {
    BoxItemDto,
    SpecificationDto,
    VariantLevelDto,
    VariantConfigDto,
} from './create-variable-product.dto';

// ============================================
// UPDATE VARIANT DTO - For updating individual variants
// ============================================

/**
 * DTO for updating a single variant
 */
export class UpdateVariantDto {
    @IsOptional()
    @IsBoolean()
    isEnabled?: boolean;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    price?: number;

    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    offerPrice?: number;

    @IsOptional()
    @IsString()
    offerValidFrom?: string;

    @IsOptional()
    @IsString()
    offerValidTo?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean;

    @IsOptional()
    @IsInt()
    @Min(1)
    purchaseLimit?: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    sellerSku?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    @Max(1000)
    packageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageHeight?: number;

    // Custom info overrides
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @IsString({ each: true })
    customHighlights?: string[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    customSpecifications?: SpecificationDto[];

    @IsOptional()
    @IsString()
    customOverview?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    customWhatInBox?: BoxItemDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    customFreeItems?: BoxItemDto[];

    @IsOptional()
    @IsEnum(WarrantyType)
    customWarrantyType?: WarrantyType;

    @IsOptional()
    @IsInt()
    @Min(1)
    customWarrantyPeriod?: number;

    @IsOptional()
    @IsEnum(WarrantyUnit)
    customWarrantyUnit?: WarrantyUnit;

    @IsOptional()
    @IsString()
    customWarrantyPolicy?: string;

    /**
     * Reset this variant to use common info (removes all custom overrides)
     */
    @IsOptional()
    @IsBoolean()
    resetToCommonInfo?: boolean;
}

// ============================================
// BULK EDIT DTOs
// ============================================

/**
 * DTO for bulk editing all variants
 */
export class BulkEditVariantsDto {
    /**
     * Apply to specific variants (empty = all variants)
     */
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid variant ID format (must be CUID)' })
    variantIds?: string[];

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    price?: number;

    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    offerPrice?: number;

    @IsOptional()
    @IsString()
    offerValidFrom?: string;

    @IsOptional()
    @IsString()
    offerValidTo?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasPurchaseLimit?: boolean;

    @IsOptional()
    @IsInt()
    @Min(1)
    purchaseLimit?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    @Max(1000)
    packageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageHeight?: number;

    /**
     * Reset all selected variants to default values
     */
    @IsOptional()
    @IsBoolean()
    resetToDefaults?: boolean;
}

// ============================================
// MAIN UPDATE DTO
// ============================================

/**
 * DTO for updating a variable product
 */
export class UpdateVariableProductDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    @IsOptional()
    @IsString()
    @MinLength(10, { message: 'Product title must be at least 10 characters' })
    @MaxLength(140, { message: 'Product title must not exceed 140 characters' })
    @Transform(({ value }) => value?.trim())
    title?: string;

    @IsOptional()
    @IsBoolean()
    changeTitleWithVariant?: boolean;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id?: string;

    @IsOptional()
    @IsString()
    brandId?: string;

    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(50)
    pendingBrandName?: string;

    @IsOptional()
    @IsEnum(ConditionType)
    condition?: ConditionType;

    // ============================================
    // VARIANT CONFIGURATION
    // ============================================

    /**
     * Update variant levels (add/remove/modify)
     * Note: Modifying levels may require regenerating variants
     */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(3)
    @ValidateNested({ each: true })
    @Type(() => VariantLevelDto)
    variantLevels?: VariantLevelDto[];

    /**
     * Add new variants or update existing ones
     */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => VariantConfigDto)
    variants?: VariantConfigDto[];

    // ============================================
    // DEFAULT VALUES
    // ============================================

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    defaultPrice?: number;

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
    @IsInt()
    @Min(1)
    defaultPurchaseLimit?: number;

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
    // MEDIA
    // ============================================

    @IsOptional()
    @IsEnum(VideoType)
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

    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean;

    // ============================================
    // COMMON PRODUCT DETAILS
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(10)
    @IsString({ each: true })
    @MinLength(10, { each: true })
    @MaxLength(100, { each: true })
    highlights?: string[];

    @IsOptional()
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    specifications?: SpecificationDto[];

    @IsOptional()
    @IsString()
    @MinLength(50)
    @MaxLength(10000)
    overview?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    whatInBox?: BoxItemDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BoxItemDto)
    freeItems?: BoxItemDto[];

    // ============================================
    // PRICING & AVAILABILITY
    // ============================================

    @IsOptional()
    @IsBoolean()
    availability?: boolean;

    // ============================================
    // IMPORT INFORMATION
    // ============================================

    @IsOptional()
    @IsBoolean()
    isImported?: boolean;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format (must be CUID)' })
    importCountryId?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(30)
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION
    // ============================================

    @IsOptional()
    @IsEnum(WarrantyType)
    warrantyType?: WarrantyType;

    @IsOptional()
    @IsInt()
    @Min(1)
    warrantyPeriod?: number;

    @IsOptional()
    @IsEnum(WarrantyUnit)
    warrantyUnit?: WarrantyUnit;

    @IsOptional()
    @IsString()
    warrantyPolicy?: string;
}
