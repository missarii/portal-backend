import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { ExplorePaginationDto } from './explore-pagination.dto';

export const exploreBusinessCardSelect = {
  id: true,
  businessId: true,
  name: true,
  profileImageUrl: true,
  coverImageUrl: true,
  avgRating: true,
  reviewCount: true,
  isSponsored: true,
  mainCategory: { select: { name: true } },
  address: {
    select: {
      cityId: true,
      districtId: true,
      latitude: true,
      longitude: true,
    },
  },
  channels: {
    select: {
      kind: true,
      e164: true,
    },
  },
  hoursDays: {
    select: {
      dayOfWeek: true,
      isOpen: true,
      is24Hours: true,
      slots: {
        select: {
          openTime: true,
          closeTime: true,
        },
      },
    },
  },
} satisfies Prisma.BusinessSelect;

export type ExploreBusinessCardRecord = Prisma.BusinessGetPayload<{
  select: typeof exploreBusinessCardSelect;
}>;

export class ExploreBusinessCardDto {
  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ nullable: true })
  profileImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  categoryName: string | null;

  @ApiProperty()
  avgRating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiPropertyOptional({
    nullable: true,
    description: 'null when opening hours are not set',
  })
  isOpen: boolean | null;

  @ApiPropertyOptional({ nullable: true })
  locationLabel: string | null;

  @ApiPropertyOptional({ nullable: true })
  latitude: number | null;

  @ApiPropertyOptional({ nullable: true })
  longitude: number | null;

  @ApiPropertyOptional({ nullable: true })
  phoneE164: string | null;

  @ApiPropertyOptional({ nullable: true })
  whatsappE164: string | null;

  @ApiProperty()
  isSaved: boolean;

  @ApiProperty()
  isSponsored: boolean;

  @ApiProperty({ example: '/business/PL-BIZ-LK-XXXXXXXX' })
  sharePath: string;

  static fromRecord(
    row: ExploreBusinessCardRecord,
    extras: {
      locationLabel: string | null;
      isOpen: boolean | null;
      isSaved: boolean;
      phoneE164: string | null;
      whatsappE164: string | null;
    },
  ): ExploreBusinessCardDto {
    const dto = new ExploreBusinessCardDto();
    dto.businessId = row.businessId;
    dto.name = row.name;
    dto.profileImageUrl = row.profileImageUrl;
    dto.coverImageUrl = row.coverImageUrl;
    dto.categoryName = row.mainCategory?.name ?? null;
    dto.avgRating = row.avgRating;
    dto.reviewCount = row.reviewCount;
    dto.isOpen = extras.isOpen;
    dto.locationLabel = extras.locationLabel;
    dto.latitude = row.address?.latitude ?? null;
    dto.longitude = row.address?.longitude ?? null;
    dto.phoneE164 = extras.phoneE164;
    dto.whatsappE164 = extras.whatsappE164;
    dto.isSaved = extras.isSaved;
    dto.isSponsored = row.isSponsored;
    dto.sharePath = `/business/${row.businessId}`;
    return dto;
  }
}

export class ExploreBusinessListResponseDto {
  @ApiProperty({ type: [ExploreBusinessCardDto] })
  businesses: ExploreBusinessCardDto[];

  @ApiProperty({ type: ExplorePaginationDto })
  pagination: ExplorePaginationDto;

  static create(
    businesses: ExploreBusinessCardDto[],
    page: number,
    limit: number,
    total: number,
  ): ExploreBusinessListResponseDto {
    const dto = new ExploreBusinessListResponseDto();
    dto.businesses = businesses;
    dto.pagination = ExplorePaginationDto.create(page, limit, total);
    return dto;
  }
}
