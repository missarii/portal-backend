import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessGalleryMediaKind, Prisma } from '@prisma/client';

export const OWNER_GALLERY_LIMIT = 12;
export const USER_GALLERY_LIMIT = 4;

export const businessGalleryImageSelect = {
  id: true,
  url: true,
  kind: true,
  thumbnailUrl: true,
  uploadedByUserId: true,
  createdAt: true,
} satisfies Prisma.BusinessGalleryImageSelect;

export type BusinessGalleryImageRecord = Prisma.BusinessGalleryImageGetPayload<{
  select: typeof businessGalleryImageSelect;
}>;

export class GalleryImageItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  url: string;

  @ApiProperty({ enum: BusinessGalleryMediaKind })
  kind: BusinessGalleryMediaKind;

  @ApiPropertyOptional({ nullable: true })
  thumbnailUrl: string | null;

  @ApiProperty()
  uploadedByUserId: string;

  @ApiProperty()
  isOwnerUpload: boolean;

  @ApiProperty()
  createdAt: Date;

  static fromPrisma(
    row: BusinessGalleryImageRecord,
    ownerUserId: string,
  ): GalleryImageItemDto {
    const dto = new GalleryImageItemDto();
    dto.id = row.id;
    dto.url = row.url;
    dto.kind = row.kind;
    dto.thumbnailUrl = row.thumbnailUrl;
    dto.uploadedByUserId = row.uploadedByUserId;
    dto.isOwnerUpload = row.uploadedByUserId === ownerUserId;
    dto.createdAt = row.createdAt;
    return dto;
  }
}

export class GalleryCountsDto {
  @ApiProperty()
  all: number;

  @ApiProperty()
  owner: number;

  @ApiProperty()
  users: number;
}

export class GalleryPaginationDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;

  @ApiProperty()
  hasNext: boolean;

  @ApiProperty()
  hasPrev: boolean;

  static create(
    page: number,
    limit: number,
    total: number,
  ): GalleryPaginationDto {
    const dto = new GalleryPaginationDto();
    dto.page = page;
    dto.limit = limit;
    dto.total = total;
    dto.totalPages = Math.ceil(total / limit) || 1;
    dto.hasNext = page < dto.totalPages;
    dto.hasPrev = page > 1;
    return dto;
  }
}

export class ManageBusinessGalleryListDto {
  @ApiProperty({ type: [GalleryImageItemDto] })
  images: GalleryImageItemDto[];

  @ApiProperty({ type: GalleryCountsDto })
  counts: GalleryCountsDto;

  @ApiProperty({ example: OWNER_GALLERY_LIMIT })
  ownerUploadLimit: number;

  @ApiProperty()
  ownerUploadCount: number;
}

export class ManageBusinessGalleryListResponseDto {
  @ApiProperty({ type: ManageBusinessGalleryListDto })
  gallery: ManageBusinessGalleryListDto;

  @ApiProperty({ type: GalleryPaginationDto })
  pagination: GalleryPaginationDto;

  static fromPrisma(params: {
    rows: BusinessGalleryImageRecord[];
    ownerUserId: string;
    counts: GalleryCountsDto;
    page: number;
    limit: number;
    total: number;
  }): ManageBusinessGalleryListResponseDto {
    const dto = new ManageBusinessGalleryListResponseDto();
    dto.gallery = new ManageBusinessGalleryListDto();
    dto.gallery.images = params.rows.map((row) =>
      GalleryImageItemDto.fromPrisma(row, params.ownerUserId),
    );
    dto.gallery.counts = params.counts;
    dto.gallery.ownerUploadLimit = OWNER_GALLERY_LIMIT;
    dto.gallery.ownerUploadCount = params.counts.owner;
    dto.pagination = GalleryPaginationDto.create(
      params.page,
      params.limit,
      params.total,
    );
    return dto;
  }
}

export class ManageBusinessGalleryUploadDto {
  @ApiProperty({ type: GalleryImageItemDto })
  image: GalleryImageItemDto;

  @ApiProperty({ type: GalleryCountsDto })
  counts: GalleryCountsDto;

  @ApiProperty({ example: OWNER_GALLERY_LIMIT })
  ownerUploadLimit: number;

  @ApiProperty()
  ownerUploadCount: number;
}

export class ManageBusinessGalleryUploadResponseDto {
  @ApiProperty({ type: ManageBusinessGalleryUploadDto })
  gallery: ManageBusinessGalleryUploadDto;

  static fromPrisma(
    row: BusinessGalleryImageRecord,
    ownerUserId: string,
    counts: GalleryCountsDto,
  ): ManageBusinessGalleryUploadResponseDto {
    const dto = new ManageBusinessGalleryUploadResponseDto();
    dto.gallery = new ManageBusinessGalleryUploadDto();
    dto.gallery.image = GalleryImageItemDto.fromPrisma(row, ownerUserId);
    dto.gallery.counts = counts;
    dto.gallery.ownerUploadLimit = OWNER_GALLERY_LIMIT;
    dto.gallery.ownerUploadCount = counts.owner;
    return dto;
  }
}

export class ManageBusinessGalleryDeleteDto {
  @ApiProperty()
  deletedCount: number;

  @ApiProperty({ type: GalleryCountsDto })
  counts: GalleryCountsDto;

  @ApiProperty({ example: OWNER_GALLERY_LIMIT })
  ownerUploadLimit: number;

  @ApiProperty()
  ownerUploadCount: number;
}

export class ManageBusinessGalleryDeleteResponseDto {
  @ApiProperty({ type: ManageBusinessGalleryDeleteDto })
  gallery: ManageBusinessGalleryDeleteDto;

  static create(
    deletedCount: number,
    counts: GalleryCountsDto,
  ): ManageBusinessGalleryDeleteResponseDto {
    const dto = new ManageBusinessGalleryDeleteResponseDto();
    dto.gallery = new ManageBusinessGalleryDeleteDto();
    dto.gallery.deletedCount = deletedCount;
    dto.gallery.counts = counts;
    dto.gallery.ownerUploadLimit = OWNER_GALLERY_LIMIT;
    dto.gallery.ownerUploadCount = counts.owner;
    return dto;
  }
}
