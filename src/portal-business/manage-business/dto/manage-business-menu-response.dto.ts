import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';

export const OWNER_MENU_LIMIT = 20;

export const businessMenuImageSelect = {
  id: true,
  url: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.BusinessMenuImageSelect;

export type BusinessMenuImageRecord = Prisma.BusinessMenuImageGetPayload<{
  select: typeof businessMenuImageSelect;
}>;

export class ManageBusinessMenuImageDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  url: string;

  @ApiProperty()
  sortOrder: number;

  static fromPrisma(row: BusinessMenuImageRecord): ManageBusinessMenuImageDto {
    const dto = new ManageBusinessMenuImageDto();
    dto.id = row.id;
    dto.url = row.url;
    dto.sortOrder = row.sortOrder;
    return dto;
  }
}

export class ManageBusinessMenuDto {
  @ApiProperty({ type: [ManageBusinessMenuImageDto] })
  images: ManageBusinessMenuImageDto[];

  @ApiProperty()
  totalCount: number;

  @ApiProperty({ example: OWNER_MENU_LIMIT })
  uploadLimit: number;
}

export class ManageBusinessMenuResponseDto {
  @ApiProperty({ type: ManageBusinessMenuDto })
  menu: ManageBusinessMenuDto;

  static fromPrisma(
    rows: BusinessMenuImageRecord[],
  ): ManageBusinessMenuResponseDto {
    const dto = new ManageBusinessMenuResponseDto();
    dto.menu = new ManageBusinessMenuDto();
    dto.menu.images = rows.map(ManageBusinessMenuImageDto.fromPrisma);
    dto.menu.totalCount = rows.length;
    dto.menu.uploadLimit = OWNER_MENU_LIMIT;
    return dto;
  }
}

export class ManageBusinessMenuUploadResponseDto {
  @ApiProperty({ type: ManageBusinessMenuImageDto })
  image: ManageBusinessMenuImageDto;

  @ApiProperty()
  totalCount: number;

  static create(
    row: BusinessMenuImageRecord,
    totalCount: number,
  ): ManageBusinessMenuUploadResponseDto {
    const dto = new ManageBusinessMenuUploadResponseDto();
    dto.image = ManageBusinessMenuImageDto.fromPrisma(row);
    dto.totalCount = totalCount;
    return dto;
  }
}

export class ManageBusinessMenuDeleteResponseDto {
  @ApiProperty()
  deletedCount: number;

  @ApiProperty()
  totalCount: number;

  static create(
    deletedCount: number,
    totalCount: number,
  ): ManageBusinessMenuDeleteResponseDto {
    const dto = new ManageBusinessMenuDeleteResponseDto();
    dto.deletedCount = deletedCount;
    dto.totalCount = totalCount;
    return dto;
  }
}
