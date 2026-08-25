import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessCategoryKind, Prisma } from '@prisma/client';

/** Shared Prisma select for category list/detail cards — reuse in owners, directory, search. */
export const businessCategoryItemSelect = {
  id: true,
  name: true,
  slug: true,
  kind: true,
  iconKey: true,
  parentId: true,
  sortOrder: true,
  showOnHome: true,
  _count: { select: { children: true } },
} satisfies Prisma.BusinessCategorySelect;

export type BusinessCategoryItemRecord = Prisma.BusinessCategoryGetPayload<{
  select: typeof businessCategoryItemSelect;
}>;

/** Single category row (L1 / L2 / L3). */
export class BusinessCategoryItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ enum: BusinessCategoryKind })
  kind: BusinessCategoryKind;

  @ApiPropertyOptional({ nullable: true })
  iconKey: string | null;

  @ApiPropertyOptional({ nullable: true })
  parentId: string | null;

  @ApiProperty()
  sortOrder: number;

  @ApiProperty()
  showOnHome: boolean;

  @ApiProperty({ description: 'Direct child category count' })
  childCount: number;

  static fromPrisma(row: BusinessCategoryItemRecord): BusinessCategoryItemDto {
    const dto = new BusinessCategoryItemDto();
    dto.id = row.id;
    dto.name = row.name;
    dto.slug = row.slug;
    dto.kind = row.kind;
    dto.iconKey = row.iconKey;
    dto.parentId = row.parentId;
    dto.sortOrder = row.sortOrder;
    dto.showOnHome = row.showOnHome;
    dto.childCount = row._count.children;
    return dto;
  }
}

/** List response wrapper. */
export class BusinessCategoriesListResponseDto {
  @ApiProperty({ type: [BusinessCategoryItemDto] })
  categories: BusinessCategoryItemDto[];

  static fromPrisma(
    rows: BusinessCategoryItemRecord[],
  ): BusinessCategoriesListResponseDto {
    const dto = new BusinessCategoriesListResponseDto();
    dto.categories = rows.map((row) => BusinessCategoryItemDto.fromPrisma(row));
    return dto;
  }
}
