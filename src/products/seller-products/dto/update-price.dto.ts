import {
    IsOptional,
    IsNumber,
    IsBoolean,
    IsString,
    ValidateNested,
    IsArray,
    IsPositive,
    Min,
    IsEnum,
    ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WholesaleDiscountType } from '@prisma/client';
import { PriceTierInputDto } from '../../wholesale-single-product/dto/price-tier.dto';

/** Per-variant price update (for VARIABLE products) */
export class UpdateVariantPriceDto {
    @IsString()
    variantId: string;

    @IsOptional()
    @IsNumber()
    @IsPositive()
    price?: number;

    @IsOptional()
    @IsNumber()
    @Min(0)
    offerPrice?: number;

    @IsOptional()
    @IsString()
    offerValidFrom?: string;

    @IsOptional()
    @IsString()
    offerValidTo?: string;
}

/**
 * Quick price update DTO — handles all 4 product types.
 *
 * Single product:     set price / hasOfferPrice / offerPrice / offerValidFrom / offerValidTo
 * Variable product:   set variants[] or use applyToAll=true with a common price
 * Wholesale products: set discountType (optional) + priceTiers[]
 */
export class UpdatePriceDto {
    // ── Single product fields ──────────────────────────────────────────────────

    @IsOptional()
    @IsNumber()
    @IsPositive()
    price?: number;

    @IsOptional()
    @IsBoolean()
    hasOfferPrice?: boolean;

    @IsOptional()
    @IsNumber()
    @Min(0)
    offerPrice?: number;

    @IsOptional()
    @IsString()
    offerValidFrom?: string;

    @IsOptional()
    @IsString()
    offerValidTo?: string;

    // ── Variable product fields ────────────────────────────────────────────────

    /**
     * If true, apply the top-level price/offerPrice/offerValidFrom/offerValidTo
     * to ALL variants at once ("Apply For All" button in the UI).
     */
    @IsOptional()
    @IsBoolean()
    applyToAll?: boolean;

    /** Per-variant price updates (used when applyToAll is false/absent) */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => UpdateVariantPriceDto)
    variants?: UpdateVariantPriceDto[];

    // ── Wholesale product fields ───────────────────────────────────────────────

    /** Optional: change the discount type. If omitted, the existing product discount type is kept. */
    @IsOptional()
    @IsEnum(WholesaleDiscountType)
    discountType?: WholesaleDiscountType;

    /** Replaces the full price-tier array. Must have at least 1 tier when provided. */
    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'At least one price tier is required' })
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers?: PriceTierInputDto[];
}
