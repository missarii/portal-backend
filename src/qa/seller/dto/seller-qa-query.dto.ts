import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export const QUESTION_STATUS_FILTERS = ['PENDING', 'ANSWERED', 'ALL'];

export class SellerQaQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: [...QUESTION_STATUS_FILTERS], description: 'ALL, PENDING or ANSWERED' })
  @IsOptional()
  @IsIn(QUESTION_STATUS_FILTERS)
  status?: string;

  @ApiPropertyOptional({ description: 'Filter to a single product (id or productId)' })
  @IsOptional()
  @IsString()
  productId?: string;
}