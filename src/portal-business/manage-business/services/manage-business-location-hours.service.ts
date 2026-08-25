import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  LocationHoursGeoNames,
  ManageBusinessLocationHoursRecord,
  ManageBusinessLocationHoursResponseDto,
  manageBusinessLocationHoursSelect,
} from '../dto/manage-business-location-hours-response.dto';
import { UpdateLocationHoursAddressDto } from '../dto/update-location-hours-address.dto';
import { UpdateLocationHoursMapDto } from '../dto/update-location-hours-map.dto';
import {
  UpdateLocationHoursDayDto,
  UpdateLocationHoursDto,
} from '../dto/update-location-hours.dto';

@Injectable()
export class ManageBusinessLocationHoursService {
  constructor(private readonly prisma: PrismaService) {}

  async getLocationAndHours(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    const row = await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    const geoNames = await this.resolveGeoNames(row.address);
    return ManageBusinessLocationHoursResponseDto.fromPrisma(row, geoNames);
  }

  async updateAddress(
    ownerUserId: string,
    businessId: string,
    dto: UpdateLocationHoursAddressDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const addressLine1 = dto.addressLine1.trim();
    if (!addressLine1) {
      throw new BadRequestException('Address Line 1 is required');
    }

    await this.assertValidLocationHierarchy({
      countryId: dto.countryId,
      provinceId: dto.provinceId,
      districtId: dto.districtId,
      cityId: dto.cityId,
    });

    const existing = await this.prisma.businessAddress.findUnique({
      where: { businessId: business.id },
      select: { latitude: true, longitude: true },
    });
    if (!existing) {
      throw new BadRequestException(
        'Business address does not exist yet; set map location first or complete registration',
      );
    }

    await this.prisma.businessAddress.update({
      where: { businessId: business.id },
      data: {
        addressLine1,
        addressLine2: dto.addressLine2?.trim() || null,
        countryId: dto.countryId,
        provinceId: dto.provinceId,
        districtId: dto.districtId,
        cityId: dto.cityId,
      },
    });

    return this.getLocationAndHours(ownerUserId, businessId);
  }

  async updateLocation(
    ownerUserId: string,
    businessId: string,
    dto: UpdateLocationHoursMapDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const existing = await this.prisma.businessAddress.findUnique({
      where: { businessId: business.id },
      select: { id: true },
    });
    if (!existing) {
      throw new BadRequestException(
        'Business address does not exist yet; complete address during registration first',
      );
    }

    await this.prisma.businessAddress.update({
      where: { businessId: business.id },
      data: {
        latitude: dto.latitude,
        longitude: dto.longitude,
      },
    });

    return this.getLocationAndHours(ownerUserId, businessId);
  }

  async updateHours(
    ownerUserId: string,
    businessId: string,
    dto: UpdateLocationHoursDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    this.assertValidHoursDays(dto.hoursDays);

    await this.prisma.$transaction(async (tx) => {
      await tx.businessHoursDay.deleteMany({
        where: { businessId: business.id },
      });

      await tx.business.update({
        where: { id: business.id },
        data: {
          hoursSameForAllDays: dto.hoursSameForAllDays,
          hoursDays: {
            create: dto.hoursDays.map((day) => ({
              dayOfWeek: day.dayOfWeek,
              isOpen: day.isOpen,
              is24Hours: day.is24Hours,
              slots: {
                create:
                  day.isOpen && !day.is24Hours
                    ? day.slots.map((slot, i) => ({
                        openTime: slot.openTime,
                        closeTime: slot.closeTime,
                        sortOrder: slot.sortOrder ?? i,
                      }))
                    : [],
              },
            })),
          },
        },
      });
    });

    return this.getLocationAndHours(ownerUserId, businessId);
  }

  private assertValidHoursDays(days: UpdateLocationHoursDayDto[]): void {
    const seen = new Set<number>();
    for (const day of days) {
      if (seen.has(day.dayOfWeek)) {
        throw new BadRequestException(
          `Duplicate dayOfWeek ${day.dayOfWeek} in hoursDays`,
        );
      }
      seen.add(day.dayOfWeek);

      if (!day.isOpen || day.is24Hours) {
        continue;
      }

      if (!day.slots.length) {
        throw new BadRequestException(
          `dayOfWeek ${day.dayOfWeek} is open and not 24 hours but has no time slots`,
        );
      }

      const normalized = day.slots.map((slot, index) => {
        const openMinutes = this.parseHhMmToMinutes(slot.openTime);
        const closeMinutes = this.parseHhMmToMinutes(slot.closeTime);
        if (closeMinutes <= openMinutes) {
          throw new BadRequestException(
            `dayOfWeek ${day.dayOfWeek}: closeTime must be after openTime for slot ${index + 1}`,
          );
        }
        return { openMinutes, closeMinutes, index };
      });

      normalized.sort((a, b) => a.openMinutes - b.openMinutes);
      for (let i = 1; i < normalized.length; i++) {
        const prev = normalized[i - 1];
        const curr = normalized[i];
        if (curr.openMinutes < prev.closeMinutes) {
          throw new BadRequestException(
            `dayOfWeek ${day.dayOfWeek}: time slots overlap`,
          );
        }
      }
    }
  }

  private parseHhMmToMinutes(value: string): number {
    const [hh, mm] = value.split(':').map((part) => Number(part));
    if (
      Number.isNaN(hh) ||
      Number.isNaN(mm) ||
      hh < 0 ||
      hh > 23 ||
      mm < 0 ||
      mm > 59
    ) {
      throw new BadRequestException(`Invalid time "${value}"`);
    }
    return hh * 60 + mm;
  }

  private async assertValidLocationHierarchy(input: {
    countryId: string;
    provinceId: string;
    districtId: string;
    cityId: string;
  }): Promise<void> {
    const [country, province, district, city] = await Promise.all([
      this.prisma.country.findFirst({
        where: { id: input.countryId, isActive: true },
        select: { id: true },
      }),
      this.prisma.province.findFirst({
        where: { id: input.provinceId, isActive: true },
        select: { id: true, countryId: true },
      }),
      this.prisma.district.findFirst({
        where: { id: input.districtId, isActive: true },
        select: { id: true, provinceId: true },
      }),
      this.prisma.city.findFirst({
        where: { id: input.cityId, isActive: true },
        select: { id: true, districtId: true },
      }),
    ]);

    if (!country) {
      throw new BadRequestException('Invalid countryId');
    }
    if (!province || province.countryId !== input.countryId) {
      throw new BadRequestException(
        'provinceId must belong to the selected country',
      );
    }
    if (!district || district.provinceId !== input.provinceId) {
      throw new BadRequestException(
        'districtId must belong to the selected province',
      );
    }
    if (!city || city.districtId !== input.districtId) {
      throw new BadRequestException(
        'cityId must belong to the selected district',
      );
    }
  }

  private async resolveGeoNames(
    address: ManageBusinessLocationHoursRecord['address'],
  ): Promise<LocationHoursGeoNames | null> {
    if (!address) {
      return null;
    }

    const [country, province, district, city] = await Promise.all([
      this.prisma.country.findUnique({
        where: { id: address.countryId },
        select: { name: true },
      }),
      this.prisma.province.findUnique({
        where: { id: address.provinceId },
        select: { name: true },
      }),
      this.prisma.district.findUnique({
        where: { id: address.districtId },
        select: { name: true },
      }),
      this.prisma.city.findUnique({
        where: { id: address.cityId },
        select: { name: true },
      }),
    ]);

    return {
      countryName: country?.name ?? null,
      provinceName: province?.name ?? null,
      districtName: district?.name ?? null,
      cityName: city?.name ?? null,
    };
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessLocationHoursRecord> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessLocationHoursSelect,
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }
}
