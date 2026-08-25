import { IsOptional, IsNumber, IsInt, Min, Max } from 'class-validator';

/**
 * Input DTO for a single price tier.
 *
 * All fields are optional at the DTO level.
 * The service enforces which fields are required based on the selected discountType.
 *
 * Tier structures per discount type:
 *
 * FIXED_PRICE:
 *   Seller provides: minQuantity, unitPrice
 *
 * DISCOUNT_AMOUNT:
 *   Seller provides: minQuantity, unitPrice, discountAmount
 *   Computed:        finalUnitPrice = unitPrice - discountAmount
 *
 * DISCOUNT_PERCENTAGE:
 *   Seller provides: minQuantity, unitPrice, discountPercentage
 *   Computed:        finalUnitPrice = unitPrice * (1 - discountPercentage / 100)
 *
 * CARTON_FIXED_PRICE:
 *   Seller provides: minCartons, cartonPrice, unitsPerCarton
 *   Computed:        unitPrice = cartonPrice / unitsPerCarton
 *
 * CARTON_DISCOUNT_AMOUNT:
 *   Seller provides: minCartons, cartonPrice, unitsPerCarton, discountAmount
 *   Computed:        finalCartonPrice = cartonPrice - discountAmount
 *                   unitPrice = finalCartonPrice / unitsPerCarton
 *
 * CARTON_DISCOUNT_PERCENTAGE:
 *   Seller provides: minCartons, cartonPrice, unitsPerCarton, discountPercentage
 *   Computed:        finalCartonPrice = cartonPrice * (1 - discountPercentage / 100)
 *                   unitPrice = finalCartonPrice / unitsPerCarton
 */
export class PriceTierInputDto {
    // ── Quantity-based fields (FIXED_PRICE, DISCOUNT_AMOUNT, DISCOUNT_PERCENTAGE) ──

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Minimum quantity must be at least 1' })
    minQuantity?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Unit price must have max 2 decimal places' })
    @Min(0.01, { message: 'Unit price must be greater than 0' })
    unitPrice?: number;

    // ── Discount fields ──

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Discount amount must have max 2 decimal places' })
    @Min(0.01, { message: 'Discount amount must be greater than 0' })
    discountAmount?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Discount percentage must have max 2 decimal places' })
    @Min(0.01, { message: 'Discount percentage must be greater than 0' })
    @Max(99.99, { message: 'Discount percentage must not exceed 99.99' })
    discountPercentage?: number;

    // ── Carton-based fields (CARTON_FIXED_PRICE, CARTON_DISCOUNT_AMOUNT, CARTON_DISCOUNT_PERCENTAGE) ──

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Minimum cartons must be at least 1' })
    minCartons?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Carton price must have max 2 decimal places' })
    @Min(0.01, { message: 'Carton price must be greater than 0' })
    cartonPrice?: number;

    @IsOptional()
    @IsInt()
    @Min(1, { message: 'Units per carton must be at least 1' })
    unitsPerCarton?: number;
}
