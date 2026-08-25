import { IsOptional, IsString, IsArray, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ProductStatus } from '@prisma/client';

export enum SellerProductSortBy {
    PRICE_ASC = 'price_asc',
    PRICE_DESC = 'price_desc',
    DATE_CREATED_DESC = 'date_created_desc',
    DATE_CREATED_ASC = 'date_created_asc',
    DATE_MODIFIED_DESC = 'date_modified_desc',
    DATE_MODIFIED_ASC = 'date_modified_asc',
    LAST_SOLD_DESC = 'last_sold_desc',
    SALES_DESC = 'sales_desc',
    VIEWS_DESC = 'views_desc',
    STOCK_ASC = 'stock_asc',
}

export class SellerProductListQueryDto {
    /**
     * Filter by product status (tab)
     * APPROVED = Active, INACTIVE = Inactive, OUT_OF_STOCK, UNDER_REVIEW, PENDING, DRAFT, REJECTED, DELETED, VIOLATION
     */
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;

    /** Search by product title or productId */
    @IsOptional()
    @IsString()
    search?: string;

    /** Category ID — any level (L1, L2, or L3). Resolved to L3 IDs internally. */
    @IsOptional()
    @IsString()
    categoryId?: string;

    /** Brand IDs — multi-select filter */
    @IsOptional()
    @Transform(({ value }) => (Array.isArray(value) ? value : value ? [value] : undefined))
    @IsArray()
    @IsString({ each: true })
    brandIds?: string[];

    /** Sort order */
    @IsOptional()
    @IsEnum(SellerProductSortBy)
    sortBy?: SellerProductSortBy = SellerProductSortBy.DATE_CREATED_DESC;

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
