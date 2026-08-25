import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessGalleryMediaKind, Prisma } from '@prisma/client';

export const USER_GALLERY_LIMIT = 4;
export const GALLERY_PREVIEW_LIMIT = 8;

export const profileGalleryImageSelect = {
  id: true,
  url: true,
  kind: true,
  thumbnailUrl: true,
  uploadedByUserId: true,
  createdAt: true,
} satisfies Prisma.BusinessGalleryImageSelect;

export type ProfileGalleryImageRecord = Prisma.BusinessGalleryImageGetPayload<{
  select: typeof profileGalleryImageSelect;
}>;

export class ProfileGalleryCountsDto {
  @ApiProperty()
  all: number;

  @ApiProperty()
  owner: number;

  @ApiProperty()
  users: number;
}

export class ProfileGalleryItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  url: string;

  @ApiProperty({ enum: BusinessGalleryMediaKind })
  kind: BusinessGalleryMediaKind;

  @ApiPropertyOptional({ nullable: true })
  thumbnailUrl: string | null;

  @ApiProperty()
  isOwnerUpload: boolean;

  @ApiProperty()
  createdAt: Date;

  static fromPrisma(
    row: ProfileGalleryImageRecord,
    ownerUserId: string,
  ): ProfileGalleryItemDto {
    const dto = new ProfileGalleryItemDto();
    dto.id = row.id;
    dto.url = row.url;
    dto.kind = row.kind;
    dto.thumbnailUrl = row.thumbnailUrl;
    dto.isOwnerUpload = row.uploadedByUserId === ownerUserId;
    dto.createdAt = row.createdAt;
    return dto;
  }
}
