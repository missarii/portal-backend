import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export enum OrderTab {
    ALL = 'ALL',
    TO_SHIP = 'TO_SHIP',
    TO_RECEIVE = 'TO_RECEIVE',
    DELIVERED = 'DELIVERED',
    CANCELLED = 'CANCELLED',
}

export class ListOrdersDto {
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
    @IsEnum(OrderTab)
    @IsOptional()
    tab?: OrderTab;

    @IsString()
    @IsOptional()
    search?: string;
}
