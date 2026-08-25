import { IsOptional, IsEnum, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum SellerPayoutStatus {
    PENDING = 'PENDING',
    SCHEDULED = 'SCHEDULED',
    PROCESSING = 'PROCESSING',
    PAID = 'PAID',
    ON_HOLD = 'ON_HOLD',
}

export enum SellerPayoutSort {
    HIGHEST_VALUE = 'HIGHEST_VALUE',
    LOWEST_VALUE = 'LOWEST_VALUE',
    NEWEST = 'NEWEST',
    OLDEST = 'OLDEST',
}

export class SellerPayoutsQueryDto {
    @IsOptional()
    @IsEnum(SellerPayoutStatus)
    status?: SellerPayoutStatus;

    @IsOptional()
    @IsString()
    search?: string; // search by order number

    @IsOptional()
    @IsEnum(SellerPayoutSort)
    sort?: SellerPayoutSort = SellerPayoutSort.NEWEST;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    limit?: number = 20;
}
