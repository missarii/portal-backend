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
import { ProductStatus, WholesaleDiscountType } from '@prisma/client';

export class WholesaleSingleProductQueryDto {
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;

    @IsOptional()
    @IsString()
    search?: string;

    @IsOptional()
    @IsString()
    categoryId?: string;

    @IsOptional()
    @IsString()
    brandId?: string;

    @IsOptional()
    @IsEnum(WholesaleDiscountType)
    discountType?: WholesaleDiscountType;

    @IsOptional()
    @Type(() => Boolean)
    availability?: boolean;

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

    @IsOptional()
    @IsString()
    @IsIn(['createdAt', 'updatedAt', 'title', 'stock'])
    sortBy?: string = 'createdAt';

    @IsOptional()
    @IsString()
    @IsIn(['asc', 'desc'])
    sortOrder?: 'asc' | 'desc' = 'desc';

    @IsOptional()
    @IsString()
    startDate?: string;

    @IsOptional()
    @IsString()
    endDate?: string;
}
