import { IsString, IsNotEmpty, IsOptional, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum WishlistDateFilter {
    ALL = 'ALL',
    LAST_1_MONTH = 'LAST_1_MONTH',
    LAST_3_MONTH = 'LAST_3_MONTH',
    LAST_6_MONTH = 'LAST_6_MONTH',
}

export class AddWishlistItemDto {
    @IsString()
    @IsNotEmpty()
    productId: string;
}

export class WishlistQueryDto {
    @IsOptional()
    @IsString()
    q?: string;

    @IsOptional()
    @IsEnum(WishlistDateFilter)
    filter?: WishlistDateFilter;

    // Year filter — e.g. year=2025. Overrides filter when present.
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(2020)
    @Max(2100)
    year?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number;
}
