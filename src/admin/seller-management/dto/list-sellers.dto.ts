import { IsEnum, IsOptional, IsInt, Min, Max, IsString, IsBoolean, IsDateString } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { RegistrationStatus } from '@prisma/client';

/**
 * DTO for listing sellers with filters
 */
export class ListSellersQueryDto {
    @IsOptional()
    @IsEnum(RegistrationStatus)
    status?: RegistrationStatus;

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

    @IsOptional()
    @IsString()
    sortBy?: string = 'createdAt';

    @IsOptional()
    @IsString()
    sortOrder?: 'asc' | 'desc' = 'desc';

    // Filter to show only sellers claimed by current admin
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    myClaims?: boolean = false;

    // Date range filters
    @IsOptional()
    @IsDateString()
    startDate?: string;

    @IsOptional()
    @IsDateString()
    endDate?: string;
}
