import { IsOptional, IsEnum, IsString, IsInt, Min, Max, IsBoolean } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ProductStatus, ProductType } from '@prisma/client';

export class ListProductsQueryDto {
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;

    @IsOptional()
    @IsEnum(ProductType)
    productType?: ProductType;

    /** Search by product title or product ID */
    @IsOptional()
    @IsString()
    search?: string;

    /** Filter by specific seller ID */
    @IsOptional()
    @IsString()
    sellerId?: string;

    /** Show only products claimed by the requesting admin */
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    myClaims?: boolean;

    /**
     * Filter resubmitted products only (PENDING status with a prior rejection).
     * Cannot be used together with `status`.
     */
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    resubmitted?: boolean;

    @IsOptional()
    @IsString()
    startDate?: string;

    @IsOptional()
    @IsString()
    endDate?: string;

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
    limit?: number = 10;
}
