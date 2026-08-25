import {
    IsOptional,
    IsArray,
    IsString,
    IsBoolean,
    IsInt,
    Min,
    Max,
    IsNumber,
    MaxLength,
    Matches,
    ValidateIf,
} from 'class-validator';

/**
 * DTO for bulk-updating wholesale product variants.
 * No price fields — pricing is at product level (discountType + priceTiers).
 */
export class BulkUpdateWholesaleVariantsDto {
    /**
     * Specific variant IDs to update.
     * When omitted, the update applies to ALL variants on the product.
     */
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid variant ID format (must be CUID)' })
    variantIds?: string[];

    @IsOptional()
    @IsBoolean()
    availability?: boolean;

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean;

    @ValidateIf((o) => o.hasSellerSku === true)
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

    /**
     * Reset all selected variants to the product-level default values.
     * When true, all other fields in this DTO are ignored.
     */
    @IsOptional()
    @IsBoolean()
    resetToDefaults?: boolean;
}
