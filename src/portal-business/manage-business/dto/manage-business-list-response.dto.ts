import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessListingStatus, Prisma } from '@prisma/client';

/** Lean select for Manage My Business list cards. */
export const manageBusinessListItemSelect = {
  id: true,
  businessId: true,
  name: true,
  profileImageUrl: true,
  avgRating: true,
  reviewCount: true,
  status: true,
  mainCategory: { select: { name: true } },
  address: {
    select: {
      cityId: true,
      districtId: true,
    },
  },
} satisfies Prisma.BusinessSelect;

export type ManageBusinessListItemRecord = Prisma.BusinessGetPayload<{
  select: typeof manageBusinessListItemSelect;
}>;

export class ManageBusinessListItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ nullable: true })
  profileImageUrl: string | null;

  @ApiProperty()
  avgRating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty({ enum: BusinessListingStatus })
  status: BusinessListingStatus;

  @ApiPropertyOptional({ nullable: true })
  categoryName: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Display label, e.g. "City, District"',
  })
  locationLabel: string | null;

  static fromPrisma(
    row: ManageBusinessListItemRecord,
    locationLabel: string | null,
  ): ManageBusinessListItemDto {
    const dto = new ManageBusinessListItemDto();
    dto.id = row.id;
    dto.businessId = row.businessId;
    dto.name = row.name;
    dto.profileImageUrl = row.profileImageUrl;
    dto.avgRating = row.avgRating;
    dto.reviewCount = row.reviewCount;
    dto.status = row.status;
    dto.categoryName = row.mainCategory?.name ?? null;
    dto.locationLabel = locationLabel;
    return dto;
  }
}

export class ManageBusinessListResponseDto {
  @ApiProperty({ type: [ManageBusinessListItemDto] })
  businesses: ManageBusinessListItemDto[];

  static fromItems(
    items: ManageBusinessListItemDto[],
  ): ManageBusinessListResponseDto {
    const dto = new ManageBusinessListResponseDto();
    dto.businesses = items;
    return dto;
  }
}
