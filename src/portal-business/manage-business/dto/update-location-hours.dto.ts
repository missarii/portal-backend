import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class UpdateLocationHoursSlotDto {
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

export class UpdateLocationHoursDayDto {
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

  @ApiProperty({ type: [UpdateLocationHoursSlotDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateLocationHoursSlotDto)
  slots: UpdateLocationHoursSlotDto[];
}

export class UpdateLocationHoursDto {
  @ApiProperty({ description: 'UI "Same for all day" toggle' })
  @IsBoolean()
  hoursSameForAllDays: boolean;

  @ApiProperty({ type: [UpdateLocationHoursDayDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => UpdateLocationHoursDayDto)
  hoursDays: UpdateLocationHoursDayDto[];
}
