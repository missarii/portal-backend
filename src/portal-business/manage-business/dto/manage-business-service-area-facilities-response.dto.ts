import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessServiceAreaLevel, Prisma } from '@prisma/client';

export const manageBusinessServiceAreaFacilitiesSelect = {
  id: true,
  businessId: true,
  servesAllIsland: true,
  serviceAreas: {
    select: {
      id: true,
      level: true,
      locationId: true,
    },
  },
  facilityLinks: {
    select: {
      facility: {
        select: {
          id: true,
          code: true,
          name: true,
          iconKey: true,
          sortOrder: true,
          isActive: true,
        },
      },
    },
  },
} satisfies Prisma.BusinessSelect;

export type ManageBusinessServiceAreaFacilitiesRecord =
  Prisma.BusinessGetPayload<{
    select: typeof manageBusinessServiceAreaFacilitiesSelect;
  }>;

export type ServiceAreaResolvedNames = {
  name: string;
  provinceName: string | null;
  districtName: string | null;
};

export class BusinessServiceAreaItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: BusinessServiceAreaLevel })
  level: BusinessServiceAreaLevel;

  @ApiProperty()
  locationId: string;

  @ApiProperty()
  name: string;

  @ApiPropertyOptional({ nullable: true })
  provinceName: string | null;

  @ApiPropertyOptional({ nullable: true })
  districtName: string | null;
}

export class BusinessFacilityItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'FREE_WIFI' })
  code: string;

  @ApiProperty({ example: 'Free Wi-Fi' })
  name: string;

  @ApiProperty({ example: 'free_wifi' })
  iconKey: string;

  @ApiProperty()
  sortOrder: number;

  static fromPrisma(row: {
    id: string;
    code: string;
    name: string;
    iconKey: string;
    sortOrder: number;
  }): BusinessFacilityItemDto {
    const dto = new BusinessFacilityItemDto();
    dto.id = row.id;
    dto.code = row.code;
    dto.name = row.name;
    dto.iconKey = row.iconKey;
    dto.sortOrder = row.sortOrder;
    return dto;
  }
}

export class ManageBusinessServiceAreaFacilitiesDto {
  @ApiProperty()
  businessId: string;

  @ApiProperty()
  servesAllIsland: boolean;

  @ApiProperty({ type: [BusinessServiceAreaItemDto] })
  serviceAreas: BusinessServiceAreaItemDto[];

  @ApiProperty({ type: [BusinessFacilityItemDto] })
  facilities: BusinessFacilityItemDto[];

  static fromPrisma(
    row: ManageBusinessServiceAreaFacilitiesRecord,
    areaNames: Map<string, ServiceAreaResolvedNames>,
  ): ManageBusinessServiceAreaFacilitiesDto {
    const dto = new ManageBusinessServiceAreaFacilitiesDto();
    dto.businessId = row.businessId;
    dto.servesAllIsland = row.servesAllIsland;
    dto.serviceAreas = row.servesAllIsland
      ? []
      : row.serviceAreas.map((area) => {
          const resolved = areaNames.get(`${area.level}:${area.locationId}`);
          return {
            id: area.id,
            level: area.level,
            locationId: area.locationId,
            name: resolved?.name ?? area.locationId,
            provinceName: resolved?.provinceName ?? null,
            districtName: resolved?.districtName ?? null,
          };
        });
    dto.facilities = row.facilityLinks
      .filter((link) => link.facility.isActive)
      .map((link) => BusinessFacilityItemDto.fromPrisma(link.facility))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return dto;
  }
}

export class ManageBusinessServiceAreaFacilitiesResponseDto {
  @ApiProperty({ type: ManageBusinessServiceAreaFacilitiesDto })
  serviceAreaAndFacilities: ManageBusinessServiceAreaFacilitiesDto;

  static fromPrisma(
    row: ManageBusinessServiceAreaFacilitiesRecord,
    areaNames: Map<string, ServiceAreaResolvedNames>,
  ): ManageBusinessServiceAreaFacilitiesResponseDto {
    const dto = new ManageBusinessServiceAreaFacilitiesResponseDto();
    dto.serviceAreaAndFacilities =
      ManageBusinessServiceAreaFacilitiesDto.fromPrisma(row, areaNames);
    return dto;
  }
}

export class BusinessFacilityCatalogResponseDto {
  @ApiProperty({ type: [BusinessFacilityItemDto] })
  facilities: BusinessFacilityItemDto[];

  static fromPrisma(
    rows: {
      id: string;
      code: string;
      name: string;
      iconKey: string;
      sortOrder: number;
    }[],
  ): BusinessFacilityCatalogResponseDto {
    const dto = new BusinessFacilityCatalogResponseDto();
    dto.facilities = rows.map(BusinessFacilityItemDto.fromPrisma);
    return dto;
  }
}
