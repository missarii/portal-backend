import { IsOptional, IsString, IsEnum, IsInt, Min, Max, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ProductStatus } from '@prisma/client';

/**
 * Query DTO for listing variable products
 */
export class VariableProductQueryDto {
    /**
     * Filter by status
     */
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;

    /**
     * Search by title
     */
    @IsOptional()
    @IsString()
    search?: string;

    /**
     * Filter by category (Level 3)
     */
    @IsOptional()
    @IsString()
    categoryId?: string;

    /**
     * Filter by brand
     */
    @IsOptional()
    @IsString()
    brandId?: string;

    /**
     * Filter by availability
     */
    @IsOptional()
    @IsBoolean()
    @Type(() => Boolean)
    availability?: boolean;

    /**
     * Page number (1-based)
     */
    @IsOptional()
    @IsInt()
    @Min(1)
    @Type(() => Number)
    page?: number = 1;

    /**
     * Items per page
     */
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(100)
    @Type(() => Number)
    limit?: number = 20;

    /**
     * Sort field
     */
    @IsOptional()
    @IsString()
    sortBy?: string = 'createdAt';

    /**
     * Sort order
     */
    @IsOptional()
    @IsEnum(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc' = 'desc';

    /**
     * Filter by created date (start)
     */
    @IsOptional()
    @IsString()
    startDate?: string;

    /**
     * Filter by created date (end)
     */
    @IsOptional()
    @IsString()
    endDate?: string;

    /**
     * Filter by minimum price (any variant)
     */
    @IsOptional()
    @IsInt()
    @Min(0)
    @Type(() => Number)
    minPrice?: number;

    /**
     * Filter by maximum price (any variant)
     */
    @IsOptional()
    @IsInt()
    @Min(0)
    @Type(() => Number)
    maxPrice?: number;

    /**
     * Filter by stock status
     */
    @IsOptional()
    @IsEnum(['in_stock', 'low_stock', 'out_of_stock'])
    stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock';
}
