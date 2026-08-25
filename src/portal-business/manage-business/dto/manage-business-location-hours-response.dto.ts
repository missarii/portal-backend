import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';

export const manageBusinessLocationHoursSelect = {
  id: true,
  businessId: true,
  hoursSameForAllDays: true,
  address: {
    select: {
      addressLine1: true,
      addressLine2: true,
      countryId: true,
      provinceId: true,
      districtId: true,
      cityId: true,
      latitude: true,
      longitude: true,
    },
  },
  hoursDays: {
    orderBy: { dayOfWeek: 'asc' },
    select: {
      dayOfWeek: true,
      isOpen: true,
      is24Hours: true,
      slots: {
        orderBy: { sortOrder: 'asc' },
        select: {
          openTime: true,
          closeTime: true,
          sortOrder: true,
        },
      },
    },
  },
} satisfies Prisma.BusinessSelect;

export type ManageBusinessLocationHoursRecord = Prisma.BusinessGetPayload<{
  select: typeof manageBusinessLocationHoursSelect;
}>;

export type LocationHoursGeoNames = {
  countryName: string | null;
  provinceName: string | null;
  districtName: string | null;
  cityName: string | null;
};

export class LocationHoursSlotDto {
  @ApiProperty({ example: '09:00' })
  openTime: string;

  @ApiProperty({ example: '17:00' })
  closeTime: string;

  @ApiProperty()
  sortOrder: number;
}

export class LocationHoursDayDto {
  @ApiProperty({ description: '1=Mon .. 7=Sun' })
  dayOfWeek: number;

  @ApiProperty()
  isOpen: boolean;

  @ApiProperty()
  is24Hours: boolean;

  @ApiProperty({ type: [LocationHoursSlotDto] })
  slots: LocationHoursSlotDto[];
}

export class LocationHoursAddressDto {
  @ApiProperty()
  addressLine1: string;

  @ApiPropertyOptional({ nullable: true })
  addressLine2: string | null;

  @ApiProperty()
  countryId: string;

  @ApiPropertyOptional({ nullable: true })
  countryName: string | null;

  @ApiProperty()
  provinceId: string;

  @ApiPropertyOptional({ nullable: true })
  provinceName: string | null;

  @ApiProperty()
  districtId: string;

  @ApiPropertyOptional({ nullable: true })
  districtName: string | null;

  @ApiProperty()
  cityId: string;

  @ApiPropertyOptional({ nullable: true })
  cityName: string | null;

  @ApiProperty()
  latitude: number;

  @ApiProperty()
  longitude: number;
}

export class ManageBusinessLocationHoursDto {
  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ type: LocationHoursAddressDto, nullable: true })
  address: LocationHoursAddressDto | null;

  @ApiProperty()
  hoursSameForAllDays: boolean;

  @ApiProperty({ type: [LocationHoursDayDto] })
  hoursDays: LocationHoursDayDto[];

  static fromPrisma(
    row: ManageBusinessLocationHoursRecord,
    geoNames: LocationHoursGeoNames | null,
  ): ManageBusinessLocationHoursDto {
    const dto = new ManageBusinessLocationHoursDto();
    dto.businessId = row.businessId;
    dto.hoursSameForAllDays = row.hoursSameForAllDays;
    dto.hoursDays = row.hoursDays.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      isOpen: day.isOpen,
      is24Hours: day.is24Hours,
      slots: day.slots.map((slot) => ({
        openTime: slot.openTime,
        closeTime: slot.closeTime,
        sortOrder: slot.sortOrder,
      })),
    }));
    dto.address = row.address
      ? {
          addressLine1: row.address.addressLine1,
          addressLine2: row.address.addressLine2,
          countryId: row.address.countryId,
          countryName: geoNames?.countryName ?? null,
          provinceId: row.address.provinceId,
          provinceName: geoNames?.provinceName ?? null,
          districtId: row.address.districtId,
          districtName: geoNames?.districtName ?? null,
          cityId: row.address.cityId,
          cityName: geoNames?.cityName ?? null,
          latitude: row.address.latitude,
          longitude: row.address.longitude,
        }
      : null;
    return dto;
  }
}

export class ManageBusinessLocationHoursResponseDto {
  @ApiProperty({ type: ManageBusinessLocationHoursDto })
  locationAndHours: ManageBusinessLocationHoursDto;

  static fromPrisma(
    row: ManageBusinessLocationHoursRecord,
    geoNames: LocationHoursGeoNames | null,
  ): ManageBusinessLocationHoursResponseDto {
    const dto = new ManageBusinessLocationHoursResponseDto();
    dto.locationAndHours = ManageBusinessLocationHoursDto.fromPrisma(
      row,
      geoNames,
    );
    return dto;
  }
}
