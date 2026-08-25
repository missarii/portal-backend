import {
    IsNotEmpty,
    IsString,
    MinLength,
    MaxLength,
    IsEnum,
    IsOptional,
    IsArray,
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

export class WholesaleVariantOptionImageDraftDto {
    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid media file ID format' })
    mediaFileId?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number = 0;

    @IsOptional()
    @IsBoolean()
    isPrimary?: boolean = false;
}

export class WholesaleVariantOptionDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @Transform(({ value }) => value?.trim())
    name?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    sortOrder?: number;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantOptionImageDraftDto)
    images?: WholesaleVariantOptionImageDraftDto[];

    @IsOptional()
    @IsEnum(VideoType)
    videoType?: VideoType;

    @IsOptional()
    @IsString()
    videoUrl?: string;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/, { message: 'Invalid video ID format' })
    videoFileId?: string;
}

export class WholesaleVariantLevelDraftDto {
    @IsOptional()
    @IsString()
    @MaxLength(20)
    @Transform(({ value }) => value?.trim())
    name?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(3)
    sortOrder?: number;

    @IsOptional()
    @IsBoolean()
    hasImages?: boolean = false;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantOptionDraftDto)
    options?: WholesaleVariantOptionDraftDto[];
}

export class WholesaleVariantConfigDraftDto {
    @IsOptional()
    @IsString()
    variantCombination?: string;

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean = false;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    sellerSku?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    packageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    packageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    packageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    packageHeight?: number;
}

/**
 * DTO for creating a Wholesale Variable Product Draft
 * Only title and categoryLevel3Id are required.
 */
export class CreateWholesaleVariableProductDraftDto {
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

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(8)
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true })
    imageIds?: string[];

    @IsOptional()
    @IsEnum(VideoType)
    videoType?: VideoType;

    @IsOptional()
    @IsString()
    videoUrl?: string;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/)
    videoId?: string;

    @IsOptional()
    @IsBoolean()
    hasSizeGuide?: boolean = false;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @IsString({ each: true })
    highlights?: string[];

    @IsOptional()
    @IsArray()
    specifications?: any[];

    @IsOptional()
    @IsString()
    @MaxLength(10000)
    overview?: string;

    @IsOptional()
    @IsArray()
    whatInBox?: any[];

    @IsOptional()
    @IsArray()
    freeItems?: any[];

    @IsOptional()
    @IsBoolean()
    availability?: boolean = true;

    @IsOptional()
    @IsEnum(WholesaleDiscountType)
    discountType?: WholesaleDiscountType;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers?: PriceTierInputDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(3)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantLevelDraftDto)
    variantLevels?: WholesaleVariantLevelDraftDto[];

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(1000)
    @ValidateNested({ each: true })
    @Type(() => WholesaleVariantConfigDraftDto)
    variants?: WholesaleVariantConfigDraftDto[];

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

    @IsOptional()
    @IsBoolean()
    isImported?: boolean = false;

    @IsOptional()
    @IsString()
    @Matches(/^c[a-z0-9]{24}$/)
    importCountryId?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(30)
    estimatedShippingDays?: number;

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
