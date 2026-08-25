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

export class CreateAwardDto {
  @ApiProperty({ maxLength: 50, example: 'Best Service Provider' })
  @IsString()
  @IsNotEmpty({ message: 'title is required' })
  @MaxLength(50)
  title: string;

  @ApiProperty({ maxLength: 30, example: 'City Business Awards' })
  @IsString()
  @IsNotEmpty({ message: 'awardedBy is required' })
  @MaxLength(30)
  awardedBy: string;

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
