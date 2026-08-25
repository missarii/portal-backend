import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCertificateDto {
  @ApiProperty({ maxLength: 30, example: 'ISO 9001 Quality Management' })
  @IsString()
  @IsNotEmpty({ message: 'title is required' })
  @MaxLength(30)
  title: string;

  @ApiProperty({
    maxLength: 130,
    example: 'International Standards Organization',
  })
  @IsString()
  @IsNotEmpty({ message: 'certifiedBy is required' })
  @MaxLength(130)
  certifiedBy: string;

  @ApiProperty({ example: 8, minimum: 1, maximum: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  month: number;

  @ApiProperty({ example: 2025 })
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2100)
  year: number;
}
