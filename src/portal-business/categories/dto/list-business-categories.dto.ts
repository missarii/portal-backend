import { ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessCategoryKind } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

export class ListBusinessCategoriesDto {
  @ApiPropertyOptional({ enum: BusinessCategoryKind })
  @IsOptional()
  @IsEnum(BusinessCategoryKind)
  kind?: BusinessCategoryKind;

  @ApiPropertyOptional({
    description:
      'Omit for all matching kind; use "root" or empty with kind=L1 for top level',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined) return undefined;
    if (value === '' || value === 'root') return null;
    return value as string | null;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ description: 'Keyword search on name' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  showOnHome?: boolean;
}
