import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { OrderStatus } from '@prisma/client';

export enum SellerOrderSort {
    VALUE_LOW_TO_HIGH  = 'value_low_to_high',
    VALUE_HIGH_TO_LOW  = 'value_high_to_low',
    DATE_NEWEST_FIRST  = 'date_newest_first',
    DATE_OLDEST_FIRST  = 'date_oldest_first',
}

export enum SellerOrderDateFilter {
    LAST_7_DAYS  = 'last_7_days',
    THIS_MONTH   = 'this_month',
    LAST_30_DAYS = 'last_30_days',
    LAST_90_DAYS = 'last_90_days',
    LAST_YEAR    = 'last_year',
    LIFETIME     = 'lifetime',
    CUSTOM       = 'custom',
}

export class ListSellerOrdersDto {
    @IsInt()
    @Min(1)
    @Type(() => Number)
    @IsOptional()
    page?: number = 1;

    @IsInt()
    @Min(1)
    @Type(() => Number)
    @IsOptional()
    limit?: number = 10;

    @Transform(({ value }) => value === '' ? undefined : value)
    @IsEnum(OrderStatus)
    @IsOptional()
    status?: OrderStatus;

    @IsString()
    @IsOptional()
    search?: string;

    @Transform(({ value }) => value === '' ? undefined : value)
    @IsEnum(SellerOrderSort)
    @IsOptional()
    sort?: SellerOrderSort = SellerOrderSort.DATE_NEWEST_FIRST;

    @Transform(({ value }) => value === '' ? undefined : value)
    @IsEnum(SellerOrderDateFilter)
    @IsOptional()
    dateFilter?: SellerOrderDateFilter;

    @IsDateString()
    @IsOptional()
    dateFrom?: string;

    @IsDateString()
    @IsOptional()
    dateTo?: string;
}
