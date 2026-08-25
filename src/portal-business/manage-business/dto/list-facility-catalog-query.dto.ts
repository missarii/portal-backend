import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class ListFacilityCatalogQueryDto {
  @ApiPropertyOptional({
    description: 'Case-insensitive search on facility name',
  })
  @IsOptional()
  @IsString()
  q?: string;
}
