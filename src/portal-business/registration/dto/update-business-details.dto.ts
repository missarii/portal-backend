import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
  ValidateNested,
  IsInt,
  Matches,
} from 'class-validator';

export class BusinessHoursSlotInputDto {
  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  openTime: string;

  @ApiProperty({ example: '17:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  closeTime: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class BusinessHoursDayInputDto {
  @ApiProperty({ description: '1=Mon .. 7=Sun', minimum: 1, maximum: 7 })
  @IsInt()
  @Min(1)
  @Max(7)
  dayOfWeek: number;

  @ApiProperty()
  @IsBoolean()
  isOpen: boolean;

  @ApiProperty()
  @IsBoolean()
  is24Hours: boolean;

  @ApiProperty({ type: [BusinessHoursSlotInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BusinessHoursSlotInputDto)
  slots: BusinessHoursSlotInputDto[];
}

export class UpdateBusinessDetailsDto {
  @ApiProperty({ maxLength: 50 })
  @IsString()
  @MaxLength(50)
  name: string;

  @ApiProperty({ description: 'Must be an L1 BusinessCategory id' })
  @IsString()
  mainCategoryId: string;

  @ApiProperty()
  @IsBoolean()
  hoursSameForAllDays: boolean;

  @ApiProperty({ type: [BusinessHoursDayInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BusinessHoursDayInputDto)
  hoursDays: BusinessHoursDayInputDto[];
}
