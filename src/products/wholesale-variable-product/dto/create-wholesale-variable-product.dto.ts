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
import { ConditionType, VideoType, WarrantyType, WarrantyUnit, WholesaleDiscountType } from '@prisma/client';
import { PriceTierInputDto } from '../../wholesale-single-product/dto/price-tier.dto';

// ============================================
// NESTED DTOs
// ============================================

export class WholesaleBoxItemDto {
    @IsNotEmpty()
    @IsString()
    @MaxLength(100)
    name: string;

    @IsNotEmpty()
    @IsInt()
    @Min(1)
    quantity: number;
}

export class WholesaleSpecificationDto {
    @IsNotEmpty()
    @IsString()
    @MaxLength(100)
    name: string;

    @IsNotEmpty()
    @IsString()
    @MaxLength(500)
    value: string;
}

export class WholesaleVariantOptionImageDto {
    @IsNotEmpty()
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

export class WholesaleVariantOptionDto {
    @IsNotEmpty()
    @IsString()
    @MaxLength(20, { message: 'Option name must not exceed 20 characters' })
    @Transform(({ value }) => value?.trim())
    name: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantOptionImageDto)
    images?: WholesaleVariantOptionImageDto[];

    @IsOptional()
    @IsEnum(VideoType)
    videoType?: VideoType;

    @IsOptional()
    @IsString()
    videoUrl?: string;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format (must be CUID)' })
    videoFileId?: string;
}

export class WholesaleVariantLevelDto {
    @IsNotEmpty()
    @IsString()
    @MaxLength(20)
    @Transform(({ value }) => value?.trim())
    name: string;

    @IsNotEmpty()
    @IsInt()
    @Min(1)
    @Max(3)
    sortOrder: number;

    @IsOptional()
    @IsBoolean()
    hasImages?: boolean = false;

    @IsNotEmpty()
    @IsArray()
    @ArrayMinSize(2, { message: 'Each variant level must have at least 2 options' })
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantOptionDto)
    options: WholesaleVariantOptionDto[];
}

export class WholesaleVariantConfigDto {
    @IsNotEmpty()
    @IsString()
    variantCombination: string;

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    @IsNotEmpty()
    @IsInt()
    @Min(0)
    stock: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
    @IsString()
    @MaxLength(50)
    sellerSku?: string;

    @IsNotEmpty()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    @Max(1000)
    packageWeight: number;

    @IsNotEmpty()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageLength: number;

    @IsNotEmpty()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageWidth: number;

    @IsNotEmpty()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageHeight: number;
}

// ============================================
// MAIN CREATE DTO (Publish / Submit for review)
// ============================================

export class CreateWholesaleVariableProductDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(10, { message: 'Product title must be at least 10 characters' })
    @MaxLength(200, { message: 'Product title must not exceed 200 characters' })
    @Transform(({ value }) => value?.trim())
    title: string;

    @IsNotEmpty({ message: 'Category is required' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid category ID format' })
    categoryLevel3Id: string;

    @IsOptional()
    @IsString()
    brandId?: string;

    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(50)
    pendingBrandName?: string;

    @IsNotEmpty({ message: 'Item condition is required' })
    @IsEnum(ConditionType, { message: 'Invalid condition type' })
    condition: ConditionType;

    // ============================================
    // MEDIA - IMAGES
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8)
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid image ID format' })
    imageIds?: string[];

    // ============================================
    // MEDIA - VIDEO
    // ============================================

    @IsOptional()
    @IsEnum(VideoType)
    videoType?: VideoType;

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
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format' })
    videoId?: string;

    // ============================================
    // MEDIA - SIZE GUIDE
    // ============================================

    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    // ============================================
    // PRODUCT DETAILS
    // ============================================

    @IsNotEmpty({ message: 'At least one highlight is required' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(10)
    @IsString({ each: true })
    @MinLength(10, { each: true })
    @MaxLength(100, { each: true })
    highlights: string[];

    @IsNotEmpty({ message: 'At least one specification is required' })
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => WholesaleSpecificationDto)
    specifications: WholesaleSpecificationDto[];

    @IsNotEmpty({ message: 'Product overview is required' })
    @IsString()
    @MinLength(1)
    @MaxLength(10000)
    overview: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => WholesaleBoxItemDto)
    whatInBox?: WholesaleBoxItemDto[];

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => WholesaleBoxItemDto)
    freeItems?: WholesaleBoxItemDto[];

    // ============================================
    // AVAILABILITY
    // ============================================

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    // ============================================
    // WHOLESALE PRICING (product-level — one set for all variants)
    // ============================================

    @IsNotEmpty({ message: 'Discount type is required' })
    @IsEnum(WholesaleDiscountType, { message: 'Invalid discount type' })
    discountType: WholesaleDiscountType;

    @IsNotEmpty({ message: 'At least one price tier is required' })
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers: PriceTierInputDto[];

    // ============================================
    // VARIANT LEVELS
    // ============================================

    @IsNotEmpty({ message: 'At least one variant level is required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least one variant level is required' })
    @ArrayMaxSize(3, { message: 'Maximum 3 variant levels allowed' })
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantLevelDto)
    variantLevels: WholesaleVariantLevelDto[];

    // ============================================
    // PER-VARIANT CONFIGURATION
    // ============================================

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantConfigDto)
    variants?: WholesaleVariantConfigDto[];

    // ============================================
    // DEFAULT VALUES (Apply To All Variants)
    // ============================================

    @IsOptional()
    @IsInt()
    @Min(0)
    defaultStock?: number;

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
    // IMPORT INFORMATION
    // ============================================

    @IsOptional()
    @IsBoolean()
    isImported?: boolean = false;

    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Import country is required when product is imported' })
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format' })
    importCountryId?: string;

    @ValidateIf((o) => o.isImported === true)
    @IsNotEmpty({ message: 'Estimated shipping days is required when product is imported' })
    @IsInt()
    @Min(1)
    @Max(30)
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION
    // ============================================

    @IsNotEmpty({ message: 'Warranty type is required' })
    @IsEnum(WarrantyType)
    warrantyType: WarrantyType;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty()
    @IsInt()
    @Min(1)
    warrantyPeriod?: number;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty()
    @IsEnum(WarrantyUnit)
    warrantyUnit?: WarrantyUnit;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty()
    @IsString()
    warrantyPolicy?: string;
}
