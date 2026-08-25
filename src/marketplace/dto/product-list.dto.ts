import { IsOptional, IsString, IsNumber, IsEnum, Min, Max, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

export enum MarketplaceSortBy {
    NEWEST = 'newest',
    RELEVANCE = 'relevance',
    POPULAR = 'popular',
    PRICE_ASC = 'price_asc',
    PRICE_DESC = 'price_desc',
}

export class CategoryProductsQueryDto {
    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 20;
}

export class ProductListQueryDto {
    @IsOptional()
    @IsString()
    search?: string;

    /** Level 1, 2, or 3 category ID */
    @IsOptional()
    @IsString()
    categoryId?: string;

    /** Comma-separated brand IDs */
    @IsOptional()
    @IsString()
    brandIds?: string;

    @IsOptional()
    @IsString()
    sellerId?: string;

    /**
     * Price filter applies to SINGLE and VARIABLE products only.
     * Wholesale products (price stored as JSON tiers) are excluded from price-filtered results.
     */
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    minPrice?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    maxPrice?: number;

    @IsOptional()
    @IsEnum(MarketplaceSortBy)
    sortBy?: MarketplaceSortBy = MarketplaceSortBy.NEWEST;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 20;
}
