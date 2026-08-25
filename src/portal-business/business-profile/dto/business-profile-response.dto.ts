import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessContactChannelKind,
  BusinessContactDesignation,
  BusinessEmployeeRange,
  BusinessLanguage,
  BusinessOfferingKind,
  BusinessServiceAreaLevel,
  Prisma,
} from '@prisma/client';
import { ExploreBusinessCardDto } from '../../explore/dto/explore-business-card-response.dto';
import { ProfileGalleryCountsDto, ProfileGalleryItemDto } from './profile-gallery-item.dto';
import { ProfileOfferingItemDto } from './profile-offering-item.dto';
import { ProfileQuestionsPreviewDto } from './profile-question-response.dto';
import { ProfileReviewsPreviewDto } from './profile-review-response.dto';

export const PAYMENT_FACILITY_CODES = [
  'ONLINE_PAYMENT',
  'CARD_PAYMENT',
  'CASH_PAYMENT',
  'CHEQUE_PAYMENT',
] as const;

export const MENU_PREVIEW_LIMIT = 6;
export const SIMILAR_PREVIEW_LIMIT = 6;

export const businessProfileSelect = {
  id: true,
  businessId: true,
  ownerUserId: true,
  name: true,
  description: true,
  profileImageUrl: true,
  coverImageUrl: true,
  avgRating: true,
  reviewCount: true,
  isSponsored: true,
  contactPersonName: true,
  designation: true,
  establishedYear: true,
  employeeRange: true,
  registrationType: true,
  languages: true,
  website: true,
  facebook: true,
  instagram: true,
  youtube: true,
  tiktok: true,
  x: true,
  linkedIn: true,
  servesAllIsland: true,
  mainCategoryId: true,
  mainCategory: { select: { name: true } },
  subCategories: {
    select: {
      category: {
        select: {
          name: true,
          slug: true,
        },
      },
    },
  },
  channels: {
    orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    select: {
      kind: true,
      e164: true,
      number: true,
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
  offeringLinks: {
    select: {
      offering: {
        select: {
          id: true,
          code: true,
          name: true,
          iconKey: true,
          kind: true,
          sortOrder: true,
          isActive: true,
        },
      },
    },
  },
  awards: {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      awardedBy: true,
      month: true,
      year: true,
      photoUrl: true,
    },
  },
  certificates: {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      title: true,
      certifiedBy: true,
      month: true,
      year: true,
      photoUrl: true,
    },
  },
  professionalAssociations: {
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
    },
  },
  menuImages: {
    orderBy: { sortOrder: 'asc' },
    take: MENU_PREVIEW_LIMIT,
    select: {
      id: true,
      url: true,
      sortOrder: true,
    },
  },
  galleryImages: {
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: {
      id: true,
      url: true,
      kind: true,
      thumbnailUrl: true,
      uploadedByUserId: true,
      createdAt: true,
    },
  },
  _count: {
    select: {
      menuImages: true,
    },
  },
} satisfies Prisma.BusinessSelect;

export type BusinessProfileRecord = Prisma.BusinessGetPayload<{
  select: typeof businessProfileSelect;
}>;

export class ProfileIdentityDto {
  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ nullable: true })
  categoryName: string | null;

  @ApiProperty()
  avgRating: number;

  @ApiProperty()
  reviewCount: number;

  @ApiProperty()
  isSaved: boolean;

  @ApiProperty()
  isSponsored: boolean;

  @ApiProperty({ example: '/business/PL-BIZ-LK-XXXXXXXX' })
  sharePath: string;
}

export class ProfileOpenStatusDto {
  @ApiPropertyOptional({ nullable: true })
  isOpen: boolean | null;

  @ApiPropertyOptional({ nullable: true })
  hint: string | null;
}

export class ProfileActionsDto {
  @ApiPropertyOptional({ nullable: true })
  phoneE164: string | null;

  @ApiPropertyOptional({ nullable: true })
  whatsappE164: string | null;

  @ApiPropertyOptional({ nullable: true })
  landlineE164: string | null;

  @ApiPropertyOptional({ nullable: true })
  faxE164: string | null;

  @ApiPropertyOptional({ nullable: true })
  email: string | null;

  @ApiPropertyOptional({ nullable: true })
  website: string | null;

  @ApiPropertyOptional({ nullable: true })
  facebook: string | null;

  @ApiPropertyOptional({ nullable: true })
  instagram: string | null;

  @ApiPropertyOptional({ nullable: true })
  youtube: string | null;

  @ApiPropertyOptional({ nullable: true })
  tiktok: string | null;

  @ApiPropertyOptional({ nullable: true })
  x: string | null;

  @ApiPropertyOptional({ nullable: true })
  linkedIn: string | null;

  @ApiPropertyOptional({ nullable: true })
  latitude: number | null;

  @ApiPropertyOptional({ nullable: true })
  longitude: number | null;
}

export class ProfileMediaDto {
  @ApiPropertyOptional({ nullable: true })
  profileImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverImageUrl: string | null;

  @ApiProperty({ type: [ProfileGalleryItemDto] })
  preview: ProfileGalleryItemDto[];

  @ApiProperty({ type: ProfileGalleryCountsDto })
  counts: ProfileGalleryCountsDto;
}

export class ProfileHoursSlotDto {
  @ApiProperty()
  openTime: string;

  @ApiProperty()
  closeTime: string;

  @ApiProperty()
  sortOrder: number;
}

export class ProfileHoursDayDto {
  @ApiProperty({ description: '1=Mon .. 7=Sun' })
  dayOfWeek: number;

  @ApiProperty()
  isOpen: boolean;

  @ApiProperty()
  is24Hours: boolean;

  @ApiProperty({ type: [ProfileHoursSlotDto] })
  slots: ProfileHoursSlotDto[];
}

export class ProfileHoursDto {
  @ApiPropertyOptional({ nullable: true })
  todaySummary: string | null;

  @ApiProperty({ type: [ProfileHoursDayDto] })
  days: ProfileHoursDayDto[];
}

export class ProfileAddressDto {
  @ApiProperty()
  addressLine1: string;

  @ApiPropertyOptional({ nullable: true })
  addressLine2: string | null;

  @ApiPropertyOptional({ nullable: true })
  countryName: string | null;

  @ApiPropertyOptional({ nullable: true })
  provinceName: string | null;

  @ApiPropertyOptional({ nullable: true })
  districtName: string | null;

  @ApiPropertyOptional({ nullable: true })
  cityName: string | null;

  @ApiProperty()
  copyText: string;

  @ApiProperty()
  latitude: number;

  @ApiProperty()
  longitude: number;
}

export class ProfileFacilityItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  iconKey: string;
}

export class ProfileServiceAreaItemDto {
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

export class ProfileServiceAreasDto {
  @ApiProperty()
  servesAllIsland: boolean;

  @ApiProperty({ type: [ProfileServiceAreaItemDto] })
  areas: ProfileServiceAreaItemDto[];
}

export class ProfileAwardItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  awardedBy: string;

  @ApiProperty()
  month: number;

  @ApiProperty()
  year: number;

  @ApiProperty()
  photoUrl: string;
}

export class ProfileCertificateItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  certifiedBy: string;

  @ApiProperty()
  month: number;

  @ApiProperty()
  year: number;

  @ApiProperty()
  photoUrl: string;
}

export class ProfileAssociationItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;
}

export class ProfileCredentialsDto {
  @ApiProperty({ type: [ProfileAwardItemDto] })
  awards: ProfileAwardItemDto[];

  @ApiProperty({ type: [ProfileCertificateItemDto] })
  certificates: ProfileCertificateItemDto[];

  @ApiProperty({ type: [ProfileAssociationItemDto] })
  professionalAssociations: ProfileAssociationItemDto[];
}

export class ProfileDetailsDto {
  @ApiPropertyOptional({ nullable: true })
  contactPersonName: string | null;

  @ApiPropertyOptional({ enum: BusinessContactDesignation, nullable: true })
  designation: BusinessContactDesignation | null;

  @ApiProperty({ type: [String] })
  phoneNumbers: string[];

  @ApiPropertyOptional({ nullable: true })
  whatsappNumber: string | null;

  @ApiPropertyOptional({ nullable: true })
  email: string | null;

  @ApiPropertyOptional({ nullable: true })
  website: string | null;

  @ApiPropertyOptional({ nullable: true })
  establishedYear: number | null;

  @ApiPropertyOptional({ enum: BusinessEmployeeRange, nullable: true })
  employeeRange: BusinessEmployeeRange | null;

  @ApiProperty({ enum: BusinessLanguage, isArray: true })
  languages: BusinessLanguage[];

  @ApiPropertyOptional({ nullable: true })
  registrationType: string | null;
}

export class ProfileCategoryChipDto {
  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;
}

export class ProfileMenuImageDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  url: string;
}

export class ProfileMenuDto {
  @ApiProperty({ type: [ProfileMenuImageDto] })
  preview: ProfileMenuImageDto[];

  @ApiProperty()
  totalCount: number;
}

export class BusinessProfileDto {
  @ApiProperty({ type: ProfileIdentityDto })
  identity: ProfileIdentityDto;

  @ApiProperty({ type: ProfileOpenStatusDto })
  openStatus: ProfileOpenStatusDto;

  @ApiProperty({ type: ProfileActionsDto })
  actions: ProfileActionsDto;

  @ApiProperty({ type: ProfileMediaDto })
  media: ProfileMediaDto;

  @ApiProperty({ type: ProfileHoursDto })
  hours: ProfileHoursDto;

  @ApiPropertyOptional({ type: ProfileAddressDto, nullable: true })
  address: ProfileAddressDto | null;

  @ApiPropertyOptional({ nullable: true })
  description: string | null;

  @ApiProperty({ type: [ProfileOfferingItemDto] })
  services: ProfileOfferingItemDto[];

  @ApiProperty({ type: [ProfileOfferingItemDto] })
  foodFeatures: ProfileOfferingItemDto[];

  @ApiProperty({ type: ProfileMenuDto })
  menu: ProfileMenuDto;

  @ApiProperty({ type: [ProfileFacilityItemDto] })
  facilities: ProfileFacilityItemDto[];

  @ApiProperty({ type: [ProfileFacilityItemDto] })
  paymentMethods: ProfileFacilityItemDto[];

  @ApiProperty({ type: ProfileServiceAreasDto })
  serviceAreas: ProfileServiceAreasDto;

  @ApiProperty({ type: ProfileCredentialsDto })
  credentials: ProfileCredentialsDto;

  @ApiProperty({ type: ProfileDetailsDto })
  details: ProfileDetailsDto;

  @ApiProperty({ type: [ProfileCategoryChipDto] })
  alsoListedIn: ProfileCategoryChipDto[];

  @ApiProperty({ type: ProfileReviewsPreviewDto })
  reviewsPreview: ProfileReviewsPreviewDto;

  @ApiProperty({ type: ProfileQuestionsPreviewDto })
  questionsPreview: ProfileQuestionsPreviewDto;

  @ApiProperty({ type: [ExploreBusinessCardDto] })
  similarPreview: ExploreBusinessCardDto[];
}

export class BusinessProfileResponseDto {
  @ApiProperty({ type: BusinessProfileDto })
  profile: BusinessProfileDto;
}

export function channelValue(
  channels: BusinessProfileRecord['channels'],
  kind: BusinessContactChannelKind,
): string | null {
  const row = channels.find((c) => c.kind === kind);
  if (!row) {
    return null;
  }
  return kind === BusinessContactChannelKind.EMAIL ? row.number : row.e164;
}

export function channelValues(
  channels: BusinessProfileRecord['channels'],
  kind: BusinessContactChannelKind,
): string[] {
  return channels
    .filter((c) => c.kind === kind)
    .map((c) =>
      kind === BusinessContactChannelKind.EMAIL ? c.number : c.e164,
    );
}

export function mapFacilities(
  links: BusinessProfileRecord['facilityLinks'],
): ProfileFacilityItemDto[] {
  return links
    .filter((link) => link.facility.isActive)
    .map((link) => ({
      id: link.facility.id,
      code: link.facility.code,
      name: link.facility.name,
      iconKey: link.facility.iconKey,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function mapOfferings(
  links: BusinessProfileRecord['offeringLinks'],
  kind: BusinessOfferingKind,
): ProfileOfferingItemDto[] {
  return links
    .filter((link) => link.offering.isActive && link.offering.kind === kind)
    .sort((a, b) => a.offering.sortOrder - b.offering.sortOrder)
    .map((link) => ProfileOfferingItemDto.fromPrisma(link.offering));
}
