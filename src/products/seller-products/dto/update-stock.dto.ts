import {
    IsOptional,
    IsBoolean,
    IsString,
    ValidateNested,
    IsArray,
    IsInt,
    Min,
} from 'class-validator';
import { Type } from 'class-transformer';

/** Per-variant stock update (for VARIABLE / WHOLESALE_VARIABLE products) */
export class UpdateVariantStockDto {
    @IsString()
    variantId: string;

    @IsInt()
    @Min(0)
    stock: number;
}

/**
 * Quick stock update DTO — handles all 4 product types.
 *
 * Single / Wholesale Single:     set stock
 * Variable / Wholesale Variable: set variants[] or use applyToAll=true
 */
export class UpdateStockDto {
    // ── Single product ─────────────────────────────────────────────────────────

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    // ── Variable product ───────────────────────────────────────────────────────

    /**
     * If true, apply the top-level stock value to ALL variants
     * ("Apply For All" button in the UI).
     */
    @IsOptional()
    @IsBoolean()
    applyToAll?: boolean;

    /** Per-variant stock updates (used when applyToAll is false/absent) */
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => UpdateVariantStockDto)
    variants?: UpdateVariantStockDto[];
}
