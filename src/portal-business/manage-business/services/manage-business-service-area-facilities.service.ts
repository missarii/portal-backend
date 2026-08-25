import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessListingStatus,
  BusinessServiceAreaLevel,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  BusinessFacilityCatalogResponseDto,
  ManageBusinessServiceAreaFacilitiesRecord,
  ManageBusinessServiceAreaFacilitiesResponseDto,
  ServiceAreaResolvedNames,
  manageBusinessServiceAreaFacilitiesSelect,
} from '../dto/manage-business-service-area-facilities-response.dto';
import { UpdateFacilitiesDto } from '../dto/update-facilities.dto';
import {
  UpdateServiceAreaDto,
  UpdateServiceAreaItemDto,
} from '../dto/update-service-area.dto';

@Injectable()
export class ManageBusinessServiceAreaFacilitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async getServiceAreaAndFacilities(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    const row = await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    const areaNames = await this.resolveServiceAreaNames(row.serviceAreas);
    return ManageBusinessServiceAreaFacilitiesResponseDto.fromPrisma(
      row,
      areaNames,
    );
  }

  async getFacilityCatalog(
    ownerUserId: string,
    businessId: string,
    q?: string,
  ): Promise<BusinessFacilityCatalogResponseDto> {
    await this.findOwnedCompletedOrThrow(ownerUserId, businessId);

    const query = q?.trim();
    const rows = await this.prisma.businessFacility.findMany({
      where: {
        isActive: true,
        ...(query
          ? { name: { contains: query, mode: 'insensitive' as const } }
          : {}),
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        iconKey: true,
        sortOrder: true,
      },
    });

    return BusinessFacilityCatalogResponseDto.fromPrisma(rows);
  }

  async updateServiceArea(
    ownerUserId: string,
    businessId: string,
    dto: UpdateServiceAreaDto,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    if (dto.servesAllIsland) {
      if (dto.areas.length > 0) {
        throw new BadRequestException(
          'areas must be empty when servesAllIsland is true',
        );
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.businessServiceArea.deleteMany({
          where: { businessId: business.id },
        });
        await tx.business.update({
          where: { id: business.id },
          data: { servesAllIsland: true },
        });
      });

      return this.getServiceAreaAndFacilities(ownerUserId, businessId);
    }

    const uniqueAreas = this.dedupeAreas(dto.areas);
    await this.assertValidServiceAreas(uniqueAreas);

    await this.prisma.$transaction(async (tx) => {
      await tx.businessServiceArea.deleteMany({
        where: { businessId: business.id },
      });
      await tx.business.update({
        where: { id: business.id },
        data: {
          servesAllIsland: false,
          serviceAreas: {
            create: uniqueAreas.map((area) => ({
              level: area.level,
              locationId: area.locationId,
            })),
          },
        },
      });
    });

    return this.getServiceAreaAndFacilities(ownerUserId, businessId);
  }

  async updateFacilities(
    ownerUserId: string,
    businessId: string,
    dto: UpdateFacilitiesDto,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const uniqueIds = [...new Set(dto.facilityIds)];
    if (uniqueIds.length > 0) {
      const found = await this.prisma.businessFacility.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      if (found.length !== uniqueIds.length) {
        throw new BadRequestException(
          'One or more facilityIds are invalid or inactive',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessFacilityLink.deleteMany({
        where: { businessId: business.id },
      });
      if (uniqueIds.length > 0) {
        await tx.businessFacilityLink.createMany({
          data: uniqueIds.map((facilityId) => ({
            businessId: business.id,
            facilityId,
          })),
        });
      }
    });

    return this.getServiceAreaAndFacilities(ownerUserId, businessId);
  }

  private dedupeAreas(
    areas: UpdateServiceAreaItemDto[],
  ): UpdateServiceAreaItemDto[] {
    const seen = new Set<string>();
    const unique: UpdateServiceAreaItemDto[] = [];
    for (const area of areas) {
      const key = `${area.level}:${area.locationId}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      unique.push(area);
    }
    return unique;
  }

  private async assertValidServiceAreas(
    areas: UpdateServiceAreaItemDto[],
  ): Promise<void> {
    for (const area of areas) {
      const exists = await this.locationExists(area.level, area.locationId);
      if (!exists) {
        throw new BadRequestException(
          `Invalid ${area.level.toLowerCase()} locationId "${area.locationId}"`,
        );
      }
    }
  }

  private async locationExists(
    level: BusinessServiceAreaLevel,
    locationId: string,
  ): Promise<boolean> {
    if (level === BusinessServiceAreaLevel.PROVINCE) {
      const row = await this.prisma.province.findFirst({
        where: { id: locationId, isActive: true },
        select: { id: true },
      });
      return !!row;
    }
    if (level === BusinessServiceAreaLevel.DISTRICT) {
      const row = await this.prisma.district.findFirst({
        where: { id: locationId, isActive: true },
        select: { id: true },
      });
      return !!row;
    }
    const row = await this.prisma.city.findFirst({
      where: { id: locationId, isActive: true },
      select: { id: true },
    });
    return !!row;
  }

  private async resolveServiceAreaNames(
    areas: ManageBusinessServiceAreaFacilitiesRecord['serviceAreas'],
  ): Promise<Map<string, ServiceAreaResolvedNames>> {
    const result = new Map<string, ServiceAreaResolvedNames>();
    if (!areas.length) {
      return result;
    }

    const provinceIds = areas
      .filter((a) => a.level === BusinessServiceAreaLevel.PROVINCE)
      .map((a) => a.locationId);
    const districtIds = areas
      .filter((a) => a.level === BusinessServiceAreaLevel.DISTRICT)
      .map((a) => a.locationId);
    const cityIds = areas
      .filter((a) => a.level === BusinessServiceAreaLevel.CITY)
      .map((a) => a.locationId);

    const [provinces, districts, cities] = await Promise.all([
      this.prisma.province.findMany({
        where: { id: { in: provinceIds } },
        select: { id: true, name: true },
      }),
      this.prisma.district.findMany({
        where: { id: { in: districtIds } },
        select: {
          id: true,
          name: true,
          province: { select: { name: true } },
        },
      }),
      this.prisma.city.findMany({
        where: { id: { in: cityIds } },
        select: {
          id: true,
          name: true,
          district: {
            select: {
              name: true,
              province: { select: { name: true } },
            },
          },
        },
      }),
    ]);

    for (const province of provinces) {
      result.set(`${BusinessServiceAreaLevel.PROVINCE}:${province.id}`, {
        name: province.name,
        provinceName: province.name,
        districtName: null,
      });
    }
    for (const district of districts) {
      result.set(`${BusinessServiceAreaLevel.DISTRICT}:${district.id}`, {
        name: district.name,
        provinceName: district.province.name,
        districtName: district.name,
      });
    }
    for (const city of cities) {
      result.set(`${BusinessServiceAreaLevel.CITY}:${city.id}`, {
        name: city.name,
        provinceName: city.district.province.name,
        districtName: city.district.name,
      });
    }

    return result;
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessServiceAreaFacilitiesRecord> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessServiceAreaFacilitiesSelect,
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }
}
