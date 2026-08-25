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
import { PriceTierInputDto } from './price-tier.dto';

export class BoxItemDto {
    @IsNotEmpty({ message: 'Item name is required' })
    @IsString()
    @MaxLength(100)
    name: string;

    @IsNotEmpty()
    @IsInt()
    @Min(1)
    quantity: number;
}

export class SpecificationDto {
    @IsNotEmpty({ message: 'Specification name is required' })
    @IsString()
    @MaxLength(100)
    name: string;

    @IsNotEmpty({ message: 'Specification value is required' })
    @IsString()
    @MaxLength(500)
    value: string;
}

/**
 * DTO for creating a Wholesale Single Product (Publish / Submit for review)
 *
 * Identical to CreateSingleProductDto for all base product fields.
 * Replaces: price, offerPrice, offerValidFrom/To, hasPurchaseLimit, purchaseLimit
 * With:     discountType + priceTiers
 */
export class CreateWholesaleSingleProductDto {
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
    @ArrayMaxSize(8, { message: 'Maximum 8 product images allowed' })
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid image ID format' })
    imageIds?: string[];

    // ============================================
    // MEDIA - VIDEO
    // ============================================

    @IsOptional()
    @IsEnum(VideoType, { message: 'Invalid video type' })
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
    @MinLength(10, { each: true, message: 'Each highlight must be at least 10 characters' })
    @MaxLength(100, { each: true, message: 'Each highlight must not exceed 100 characters' })
    highlights: string[];

    @IsNotEmpty({ message: 'At least one specification is required' })
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => SpecificationDto)
    specifications: SpecificationDto[];

    @IsNotEmpty({ message: 'Product overview is required' })
    @IsString()
    @MinLength(1)
    @MaxLength(10000)
    overview: string;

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
    // PRICING & AVAILABILITY (WHOLESALE)
    // ============================================

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    /**
     * Discount type (required for publish)
     * Determines the structure of priceTiers
     */
    @IsNotEmpty({ message: 'Discount type is required' })
    @IsEnum(WholesaleDiscountType, { message: 'Invalid discount type' })
    discountType: WholesaleDiscountType;

    /**
     * Price tiers (required: at least 1 tier for publish)
     * Structure of each tier depends on discountType.
     * Tier-level validation is enforced in the service.
     */
    @IsNotEmpty({ message: 'At least one price tier is required' })
    @IsArray()
    @ArrayMinSize(1, { message: 'At least 1 price tier is required' })
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers: PriceTierInputDto[];

    // ============================================
    // STOCK
    // ============================================

    @IsNotEmpty({ message: 'Stock is required' })
    @IsInt()
    @Min(1, { message: 'Stock must be at least 1 unit' })
    stock: number;

    // ============================================
    // LOGISTICS
    // ============================================

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
    @IsString()
    @MaxLength(50)
    sellerSku?: string;

    @IsNotEmpty({ message: 'Package weight is required' })
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    @Max(1000)
    packageWeight: number;

    @IsNotEmpty({ message: 'Package length is required' })
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageLength: number;

    @IsNotEmpty({ message: 'Package width is required' })
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageWidth: number;

    @IsNotEmpty({ message: 'Package height is required' })
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageHeight: number;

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
    @IsEnum(WarrantyType, { message: 'Invalid warranty type' })
    warrantyType: WarrantyType;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty period is required' })
    @IsInt()
    @Min(1)
    warrantyPeriod?: number;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty unit is required' })
    @IsEnum(WarrantyUnit)
    warrantyUnit?: WarrantyUnit;

    @ValidateIf((o) => o.warrantyType !== WarrantyType.NO_WARRANTY)
    @IsNotEmpty({ message: 'Warranty policy is required' })
    @IsString()
    @MinLength(1)
    warrantyPolicy?: string;
}
