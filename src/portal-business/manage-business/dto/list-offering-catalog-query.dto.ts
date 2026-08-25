import { ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessOfferingKind } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';

export class ListOfferingCatalogQueryDto {
  @ApiPropertyOptional({ enum: BusinessOfferingKind })
  @IsOptional()
  @IsEnum(BusinessOfferingKind)
  kind?: BusinessOfferingKind;

  @ApiPropertyOptional({
    description: 'Case-insensitive search on offering name',
  })
  @IsOptional()
  @IsString()
  q?: string;
}
