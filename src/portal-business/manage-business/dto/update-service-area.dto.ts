import { ApiProperty } from '@nestjs/swagger';
import { BusinessServiceAreaLevel } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsString,
  ValidateNested,
} from 'class-validator';

export class UpdateServiceAreaItemDto {
  @ApiProperty({ enum: BusinessServiceAreaLevel })
  @IsEnum(BusinessServiceAreaLevel)
  level: BusinessServiceAreaLevel;

  @ApiProperty()
  @IsString()
  locationId: string;
}

export class UpdateServiceAreaDto {
  @ApiProperty({
    description:
      'When true, business serves all of Sri Lanka and areas must be empty',
  })
  @IsBoolean()
  servesAllIsland: boolean;

  @ApiProperty({
    type: [UpdateServiceAreaItemDto],
    description: 'Must be empty when servesAllIsland is true',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateServiceAreaItemDto)
  areas: UpdateServiceAreaItemDto[];
}
