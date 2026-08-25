import {
    IsInt,
    IsOptional,
    IsString,
    IsArray,
    ArrayMaxSize,
    ArrayMinSize,
    Min,
    Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class HomeLimitQueryDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(50)
    limit?: number = 10;
}

export class HomePaginatedQueryDto {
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

export class BatchProductsDto {
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(30)
    @IsString({ each: true })
    ids: string[];
}

export class SyncGuestViewsDto {
    @IsString()
    guestId: string;
}
