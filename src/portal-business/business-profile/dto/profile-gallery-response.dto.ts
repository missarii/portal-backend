import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ProfileGalleryCountsDto, ProfileGalleryItemDto } from './profile-gallery-item.dto';
import { ProfilePaginationDto } from './profile-pagination.dto';

export enum ProfileGallerySource {
  ALL = 'all',
  OWNER = 'owner',
  USERS = 'users',
}

export class ListProfileGalleryQueryDto {
  @ApiPropertyOptional({
    enum: ProfileGallerySource,
    default: ProfileGallerySource.ALL,
  })
  @IsOptional()
  @IsEnum(ProfileGallerySource)
  source?: ProfileGallerySource = ProfileGallerySource.ALL;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class ProfileGalleryListDto {
  @ApiProperty({ type: [ProfileGalleryItemDto] })
  images: ProfileGalleryItemDto[];

  @ApiProperty({ type: ProfileGalleryCountsDto })
  counts: ProfileGalleryCountsDto;
}

export class ProfileGalleryListResponseDto {
  @ApiProperty({ type: ProfileGalleryListDto })
  gallery: ProfileGalleryListDto;

  @ApiProperty({ type: ProfilePaginationDto })
  pagination: ProfilePaginationDto;

  static create(
    images: ProfileGalleryItemDto[],
    counts: ProfileGalleryCountsDto,
    page: number,
    limit: number,
    total: number,
  ): ProfileGalleryListResponseDto {
    const dto = new ProfileGalleryListResponseDto();
    dto.gallery = new ProfileGalleryListDto();
    dto.gallery.images = images;
    dto.gallery.counts = counts;
    dto.pagination = ProfilePaginationDto.create(page, limit, total);
    return dto;
  }
}

export class ProfileGalleryUploadResponseDto {
  @ApiProperty({ type: ProfileGalleryItemDto })
  image: ProfileGalleryItemDto;

  @ApiProperty({ type: ProfileGalleryCountsDto })
  counts: ProfileGalleryCountsDto;

  static create(
    image: ProfileGalleryItemDto,
    counts: ProfileGalleryCountsDto,
  ): ProfileGalleryUploadResponseDto {
    const dto = new ProfileGalleryUploadResponseDto();
    dto.image = image;
    dto.counts = counts;
    return dto;
  }
}
