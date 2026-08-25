import { ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessEmployeeRange, BusinessLanguage } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateOverviewBusinessInformationDto {
  @ApiPropertyOptional({ nullable: true, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ownerName?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 2012 })
  @Transform(({ value }: { value: unknown }) => {
    if (value === null || value === undefined || value === '') {
      return value === '' ? null : value;
    }
    return Number(value);
  })
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(new Date().getFullYear())
  establishedYear?: number | null;

  @ApiPropertyOptional({ enum: BusinessEmployeeRange, nullable: true })
  @IsOptional()
  @IsEnum(BusinessEmployeeRange)
  employeeRange?: BusinessEmployeeRange | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 100,
    example: 'Private Limited',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  registrationType?: string | null;

  @ApiPropertyOptional({ enum: BusinessLanguage, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(BusinessLanguage, { each: true })
  languages?: BusinessLanguage[];
}
