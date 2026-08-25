import { Injectable } from '@nestjs/common';
import { BusinessServiceAreaLevel } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type BusinessAddressGeoNames = {
  countryName: string | null;
  provinceName: string | null;
  districtName: string | null;
  cityName: string | null;
};

export type ServiceAreaResolvedNames = {
  name: string;
  provinceName: string | null;
  districtName: string | null;
};

export type ServiceAreaInput = {
  level: BusinessServiceAreaLevel;
  locationId: string;
};

@Injectable()
export class BusinessGeoService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveAddressNames(
    address: {
      countryId: string;
      provinceId: string;
      districtId: string;
      cityId: string;
    } | null,
  ): Promise<BusinessAddressGeoNames | null> {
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

  async resolveServiceAreaNames(
    areas: ServiceAreaInput[],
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
}
