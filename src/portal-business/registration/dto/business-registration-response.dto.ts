import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessCategoryKind,
  BusinessContactChannelKind,
  BusinessContactDesignation,
  BusinessListingStatus,
  BusinessRegistrationStep,
  Prisma,
} from '@prisma/client';

export const businessRegistrationInclude = {
  mainCategory: {
    select: {
      id: true,
      name: true,
      slug: true,
      kind: true,
    },
  },
  channels: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] },
  hoursDays: {
    orderBy: { dayOfWeek: 'asc' },
    include: { slots: { orderBy: { sortOrder: 'asc' } } },
  },
  address: true,
} satisfies Prisma.BusinessInclude;

export type BusinessRegistrationRecord = Prisma.BusinessGetPayload<{
  include: typeof businessRegistrationInclude;
}>;

export class BusinessCategorySummaryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ enum: BusinessCategoryKind })
  kind: BusinessCategoryKind;
}

export class BusinessHoursSlotDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  openTime: string;

  @ApiProperty()
  closeTime: string;

  @ApiProperty()
  sortOrder: number;
}

export class BusinessHoursDayDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ description: '1=Mon .. 7=Sun' })
  dayOfWeek: number;

  @ApiProperty()
  isOpen: boolean;

  @ApiProperty()
  is24Hours: boolean;

  @ApiProperty({ type: [BusinessHoursSlotDto] })
  slots: BusinessHoursSlotDto[];
}

export class BusinessContactChannelDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: BusinessContactChannelKind })
  kind: BusinessContactChannelKind;

  @ApiProperty()
  countryCode: string;

  @ApiProperty()
  number: string;

  @ApiProperty()
  e164: string;

  @ApiProperty()
  isVerified: boolean;

  @ApiProperty()
  sortOrder: number;
}

export class BusinessAddressDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  addressLine1: string;

  @ApiPropertyOptional({ nullable: true })
  addressLine2: string | null;

  @ApiProperty()
  countryId: string;

  @ApiProperty()
  provinceId: string;

  @ApiProperty()
  districtId: string;

  @ApiProperty()
  cityId: string;

  @ApiProperty()
  latitude: number;

  @ApiProperty()
  longitude: number;
}

export class BusinessRegistrationDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ nullable: true })
  profileImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  mainCategoryId: string | null;

  @ApiPropertyOptional({ type: BusinessCategorySummaryDto, nullable: true })
  mainCategory: BusinessCategorySummaryDto | null;

  @ApiPropertyOptional({ nullable: true })
  contactPersonName: string | null;

  @ApiPropertyOptional({ enum: BusinessContactDesignation, nullable: true })
  designation: BusinessContactDesignation | null;

  @ApiProperty({ enum: BusinessRegistrationStep })
  registrationStep: BusinessRegistrationStep;

  @ApiProperty({ enum: BusinessListingStatus })
  status: BusinessListingStatus;

  @ApiProperty()
  hoursSameForAllDays: boolean;

  @ApiProperty({ type: [BusinessContactChannelDto] })
  channels: BusinessContactChannelDto[];

  @ApiProperty({ type: [BusinessHoursDayDto] })
  hoursDays: BusinessHoursDayDto[];

  @ApiPropertyOptional({ type: BusinessAddressDto, nullable: true })
  address: BusinessAddressDto | null;

  @ApiProperty({
    description: 'Derived step completion for registration hub UI',
  })
  steps: {
    account: boolean;
    businessDetails: boolean;
    contactDetails: boolean;
    addressDetails: boolean;
    submitted: boolean;
  };

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  static fromPrisma(row: BusinessRegistrationRecord): BusinessRegistrationDto {
    const dto = new BusinessRegistrationDto();
    dto.id = row.id;
    dto.businessId = row.businessId;
    dto.name = row.name;
    dto.profileImageUrl = row.profileImageUrl;
    dto.coverImageUrl = row.coverImageUrl;
    dto.mainCategoryId = row.mainCategoryId;
    dto.mainCategory = row.mainCategory
      ? {
          id: row.mainCategory.id,
          name: row.mainCategory.name,
          slug: row.mainCategory.slug,
          kind: row.mainCategory.kind,
        }
      : null;
    dto.contactPersonName = row.contactPersonName;
    dto.designation = row.designation;
    dto.registrationStep = row.registrationStep;
    dto.status = row.status;
    dto.hoursSameForAllDays = row.hoursSameForAllDays;
    dto.channels = row.channels.map((c) => ({
      id: c.id,
      kind: c.kind,
      countryCode: c.countryCode,
      number: c.number,
      e164: c.e164,
      isVerified: c.isVerified,
      sortOrder: c.sortOrder,
    }));
    dto.hoursDays = row.hoursDays.map((d) => ({
      id: d.id,
      dayOfWeek: d.dayOfWeek,
      isOpen: d.isOpen,
      is24Hours: d.is24Hours,
      slots: d.slots.map((s) => ({
        id: s.id,
        openTime: s.openTime,
        closeTime: s.closeTime,
        sortOrder: s.sortOrder,
      })),
    }));
    dto.address = row.address
      ? {
          id: row.address.id,
          addressLine1: row.address.addressLine1,
          addressLine2: row.address.addressLine2,
          countryId: row.address.countryId,
          provinceId: row.address.provinceId,
          districtId: row.address.districtId,
          cityId: row.address.cityId,
          latitude: row.address.latitude,
          longitude: row.address.longitude,
        }
      : null;

    const stepOrder: BusinessRegistrationStep[] = [
      BusinessRegistrationStep.ACCOUNT,
      BusinessRegistrationStep.BUSINESS_DETAILS,
      BusinessRegistrationStep.CONTACT_DETAILS,
      BusinessRegistrationStep.ADDRESS_DETAILS,
      BusinessRegistrationStep.COMPLETE,
    ];
    const idx = stepOrder.indexOf(row.registrationStep);
    dto.steps = {
      account: true,
      businessDetails: idx >= 1,
      contactDetails: idx >= 2,
      addressDetails: idx >= 3,
      submitted:
        row.registrationStep === BusinessRegistrationStep.COMPLETE ||
        row.status === BusinessListingStatus.APPROVED,
    };
    dto.createdAt = row.createdAt;
    dto.updatedAt = row.updatedAt;
    return dto;
  }
}

export class BusinessRegistrationResponseDto {
  @ApiProperty({ type: BusinessRegistrationDto })
  business: BusinessRegistrationDto;

  static fromPrisma(
    row: BusinessRegistrationRecord,
  ): BusinessRegistrationResponseDto {
    const dto = new BusinessRegistrationResponseDto();
    dto.business = BusinessRegistrationDto.fromPrisma(row);
    return dto;
  }
}

export class BusinessRegistrationsListResponseDto {
  @ApiProperty({ type: [BusinessRegistrationDto] })
  businesses: BusinessRegistrationDto[];

  static fromPrisma(
    rows: BusinessRegistrationRecord[],
  ): BusinessRegistrationsListResponseDto {
    const dto = new BusinessRegistrationsListResponseDto();
    dto.businesses = rows.map(BusinessRegistrationDto.fromPrisma);
    return dto;
  }
}
