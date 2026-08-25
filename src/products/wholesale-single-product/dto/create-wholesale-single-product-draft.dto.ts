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
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ConditionType, VideoType, WarrantyType, WarrantyUnit, WholesaleDiscountType } from '@prisma/client';
import { BoxItemDto, SpecificationDto } from './create-wholesale-single-product.dto';
import { PriceTierInputDto } from './price-tier.dto';

/**
 * DTO for saving a Wholesale Single Product as DRAFT
 *
 * Relaxed validation — only title + category + at least 1 image are required.
 * All pricing/logistics fields are optional.
 */
export class CreateWholesaleSingleProductDraftDto {
    // ============================================
    // BASIC INFORMATION
    // ============================================

    @IsNotEmpty({ message: 'Product title is required' })
    @IsString()
    @MinLength(5, { message: 'Product title must be at least 5 characters' })
    @MaxLength(200)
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

    @IsOptional()
    @IsEnum(ConditionType)
    condition?: ConditionType;

    // ============================================
    // MEDIA - IMAGES (at least 1 even for draft)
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

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format' })
    videoId?: string;

    // ============================================
    // MEDIA - SIZE GUIDE
    // ============================================

    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean;

    // ============================================
    // PRODUCT DETAILS - ALL OPTIONAL FOR DRAFT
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
    @MinLength(1)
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
    // PRICING & AVAILABILITY - OPTIONAL FOR DRAFT
    // ============================================

    @IsOptional()
    @IsBoolean()
    availability?: boolean;

    @IsOptional()
    @IsEnum(WholesaleDiscountType)
    discountType?: WholesaleDiscountType;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers?: PriceTierInputDto[];

    // ============================================
    // STOCK - OPTIONAL FOR DRAFT
    // ============================================

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    // ============================================
    // LOGISTICS - OPTIONAL FOR DRAFT
    // ============================================

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean;

    @ValidateIf((o) => o.hasSellerSku === true)
    @IsNotEmpty({ message: 'Seller SKU is required when hasSellerSku is true' })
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

    // ============================================
    // IMPORT INFORMATION - OPTIONAL FOR DRAFT
    // ============================================

    @IsOptional()
    @IsBoolean()
    isImported?: boolean;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid country ID format' })
    importCountryId?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(30)
    estimatedShippingDays?: number;

    // ============================================
    // WARRANTY INFORMATION - OPTIONAL FOR DRAFT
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
    @MinLength(1)
    warrantyPolicy?: string;
}
