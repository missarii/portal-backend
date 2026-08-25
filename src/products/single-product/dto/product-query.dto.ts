import {
    IsOptional,
    IsString,
    IsEnum,
    IsInt,
    Min,
    Max,
    IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProductStatus } from '@prisma/client';

/**
 * DTO for querying/listing products with filters and pagination
 */
export class ProductQueryDto {
    /**
     * Filter by product status
     * @example "APPROVED"
     */
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;

    /**
     * Search query (searches in title and keywords)
     * @example "Samsung Galaxy"
     */
    @IsOptional()
    @IsString()
    search?: string;

    /**
     * Filter by category (Level 3 category ID)
     * @example "clx3def456ghi789jkl012mn"
     */
    @IsOptional()
    @IsString()
    categoryId?: string;

    /**
     * Filter by brand ID
     * @example "clx4def456ghi789jkl012mn"
     */
    @IsOptional()
    @IsString()
    brandId?: string;

    /**
     * Filter by availability
     * @example true
     */
    @IsOptional()
    @Type(() => Boolean)
    availability?: boolean;

    /**
     * Page number (default: 1)
     * @example 1
     */
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    /**
     * Items per page (default: 20, max: 100)
     * @example 20
     */
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 20;

    /**
     * Sort field
     * @example "createdAt"
     */
    @IsOptional()
    @IsString()
    @IsIn(['createdAt', 'updatedAt', 'title', 'price', 'stock'])
    sortBy?: string = 'createdAt';

    /**
     * Sort order
     * @example "desc"
     */
    @IsOptional()
    @IsString()
    @IsIn(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc' = 'desc';

    /**
     * Filter products created after this date
     * @example "2025-01-01"
     */
    @IsOptional()
    @IsString()
    startDate?: string;

    /**
     * Filter products created before this date
     * @example "2025-12-31"
     */
    @IsOptional()
    @IsString()
    endDate?: string;

    /**
     * Filter by minimum price
     * @example 10000
     */
    @IsOptional()
    @Type(() => Number)
    @Min(0)
    minPrice?: number;

    /**
     * Filter by maximum price
     * @example 200000
     */
    @IsOptional()
    @Type(() => Number)
    @Min(0)
    maxPrice?: number;
}