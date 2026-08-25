import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export enum GallerySource {
  ALL = 'all',
  OWNER = 'owner',
  USERS = 'users',
}

export class ListGalleryQueryDto {
  @ApiPropertyOptional({
    enum: GallerySource,
    default: GallerySource.ALL,
    description: 'Tab filter: all, owner (Your Uploads), users (User Uploads)',
  })
  @IsOptional()
  @IsEnum(GallerySource)
  source?: GallerySource = GallerySource.ALL;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}
