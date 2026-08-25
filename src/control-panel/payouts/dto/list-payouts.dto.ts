import { IsOptional, IsEnum, IsString, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PayoutStatus } from '@prisma/client';

export enum PayoutSortBy {
    HIGHEST_VALUE = 'HIGHEST_VALUE',
    LOWEST_VALUE = 'LOWEST_VALUE',
    NEWEST = 'NEWEST',
    OLDEST = 'OLDEST',
}

export enum PayoutPeriod {
    LAST_7_DAYS = 'last7days',
    THIS_MONTH = 'thisMonth',
    LAST_30_DAYS = 'last30days',
    LAST_90_DAYS = 'last90days',
    LAST_YEAR = 'lastYear',
    LIFETIME = 'lifetime',
    CUSTOM = 'custom',
}

export class ListPayoutsDto {
    @IsOptional()
    @IsEnum(PayoutStatus)
    status?: PayoutStatus;

    // Named date-range preset. When set (and not `custom`/`lifetime`) it overrides
    // dateFrom/dateTo. `custom` uses dateFrom/dateTo; `lifetime` applies no date filter.
    @IsOptional()
    @IsEnum(PayoutPeriod)
    period?: PayoutPeriod;

    @IsOptional()
    @IsString()
    search?: string; // searches order number or seller store name

    @IsOptional()
    @IsEnum(PayoutSortBy)
    sort?: PayoutSortBy = PayoutSortBy.HIGHEST_VALUE;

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
    dateFrom?: string;

    @IsOptional()
    @IsString()
    dateTo?: string;

    // Group the flat list into seller groups (aggregates only; orders lazy-loaded on expand)
    @IsOptional()
    @IsString()
    groupBy?: 'seller';

    // Filter to a single seller — used when expanding a seller group to load its orders
    @IsOptional()
    @IsString()
    sellerId?: string;
}
