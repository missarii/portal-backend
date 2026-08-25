import { ApiProperty } from '@nestjs/swagger';
import { BusinessContactDesignation } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateOverviewDesignationDto {
  @ApiProperty({ enum: BusinessContactDesignation })
  @IsEnum(BusinessContactDesignation)
  designation: BusinessContactDesignation;
}
