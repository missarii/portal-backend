import {
    IsString,
    IsBoolean,
    IsNumber,
    IsInt,
    IsOptional,
    IsArray,
    IsEnum,
    IsPositive,
    Min,
    ValidateNested,
    ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { WholesaleDiscountType } from '@prisma/client';
import { PriceTierInputDto } from '../../wholesale-single-product/dto/price-tier.dto';

/**
 * Per-variant item for VARIABLE and WHOLESALE_VARIABLE products.
 *
 * VARIABLE: all fields apply.
 * WHOLESALE_VARIABLE: only variantId, isEnabled, stock are used
 *   (price/offer fields are ignored — pricing is product-level for wholesale).
 */
export class PriceStockVariantItemDto {
    @IsString()
    variantId: string;

    @IsBoolean()
    isEnabled: boolean;

    @IsInt()
    @Min(0)
    stock: number;

    // ── VARIABLE-only price fields (service validates presence based on product type) ──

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
    offerPrice?: number | null;

    @IsOptional()
    @IsString()
    offerValidFrom?: string | null;

    @IsOptional()
    @IsString()
    offerValidTo?: string | null;
}

/**
 * Combined price + stock update DTO.
 *
 * The request body shape determines the product type:
 *   - Has `variants` + `discountType`            → WHOLESALE_VARIABLE
 *   - Has `discountType` + `priceTiers`, no `variants` → WHOLESALE_SINGLE
 *   - Has `variants`, no `discountType`          → VARIABLE
 *   - Has `price`, no `variants`, no `discountType` → SINGLE
 *
 * All top-level fields are @IsOptional at DTO level because the required set
 * depends on the product type, which is resolved from the database. The service
 * performs strict per-type validation after loading the product.
 */
export class UpdatePriceStockDto {
    // ── SINGLE fields ──────────────────────────────────────────────────────────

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
    offerPrice?: number | null;

    @IsOptional()
    @IsString()
    offerValidFrom?: string | null;

    @IsOptional()
    @IsString()
    offerValidTo?: string | null;

    // ── SINGLE + WHOLESALE_SINGLE stock ────────────────────────────────────────

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    // ── VARIABLE + WHOLESALE_VARIABLE variants ─────────────────────────────────

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => PriceStockVariantItemDto)
    variants?: PriceStockVariantItemDto[];

    // ── WHOLESALE types ────────────────────────────────────────────────────────

    @IsOptional()
    @IsEnum(WholesaleDiscountType)
    discountType?: WholesaleDiscountType;

    @IsOptional()
    @IsArray()
    @ArrayMinSize(1, { message: 'priceTiers must have at least one tier' })
    @ValidateNested({ each: true })
    @Type(() => PriceTierInputDto)
    priceTiers?: PriceTierInputDto[];
}
