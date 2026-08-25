import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessCategoryKind,
  BusinessContactChannelKind,
  BusinessContactDesignation,
  BusinessEmployeeRange,
  BusinessLanguage,
  Prisma,
} from '@prisma/client';

export const manageBusinessOverviewSelect = {
  id: true,
  businessId: true,
  name: true,
  profileImageUrl: true,
  coverImageUrl: true,
  description: true,
  contactPersonName: true,
  designation: true,
  ownerName: true,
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
  mainCategoryId: true,
  mainCategory: {
    select: {
      id: true,
      name: true,
      slug: true,
      kind: true,
    },
  },
  subCategories: {
    select: {
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          kind: true,
        },
      },
    },
  },
  channels: {
    orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    select: {
      id: true,
      kind: true,
      countryCode: true,
      number: true,
      e164: true,
      isVerified: true,
      sortOrder: true,
    },
  },
} satisfies Prisma.BusinessSelect;

export type ManageBusinessOverviewRecord = Prisma.BusinessGetPayload<{
  select: typeof manageBusinessOverviewSelect;
}>;

export class OverviewCategoryDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ enum: BusinessCategoryKind })
  kind: BusinessCategoryKind;
}

export class OverviewContactChannelDto {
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

export class OverviewContactDto {
  @ApiPropertyOptional({ nullable: true })
  contactPersonName: string | null;

  @ApiPropertyOptional({ enum: BusinessContactDesignation, nullable: true })
  designation: BusinessContactDesignation | null;

  @ApiProperty({
    type: [OverviewContactChannelDto],
    description: 'MOBILE, WHATSAPP, LANDLINE, FAX, EMAIL channels',
  })
  channels: OverviewContactChannelDto[];
}

export class OverviewBusinessInformationDto {
  @ApiPropertyOptional({ nullable: true })
  ownerName: string | null;

  @ApiPropertyOptional({ nullable: true })
  establishedYear: number | null;

  @ApiPropertyOptional({ enum: BusinessEmployeeRange, nullable: true })
  employeeRange: BusinessEmployeeRange | null;

  @ApiPropertyOptional({ nullable: true })
  registrationType: string | null;

  @ApiProperty({ enum: BusinessLanguage, isArray: true })
  languages: BusinessLanguage[];
}

export class OverviewOnlinePresenceDto {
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
}

export class ManageBusinessOverviewDto {
  @ApiProperty()
  businessId: string;

  @ApiPropertyOptional({ nullable: true })
  name: string | null;

  @ApiPropertyOptional({ nullable: true })
  profileImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  coverImageUrl: string | null;

  @ApiPropertyOptional({ nullable: true })
  description: string | null;

  @ApiPropertyOptional({ type: OverviewCategoryDto, nullable: true })
  mainCategory: OverviewCategoryDto | null;

  @ApiProperty({ type: [OverviewCategoryDto] })
  relatedCategories: OverviewCategoryDto[];

  @ApiProperty({ type: OverviewContactDto })
  contact: OverviewContactDto;

  @ApiProperty({ type: OverviewBusinessInformationDto })
  businessInformation: OverviewBusinessInformationDto;

  @ApiProperty({ type: OverviewOnlinePresenceDto })
  onlinePresence: OverviewOnlinePresenceDto;

  static fromPrisma(
    row: ManageBusinessOverviewRecord,
  ): ManageBusinessOverviewDto {
    const dto = new ManageBusinessOverviewDto();
    dto.businessId = row.businessId;
    dto.name = row.name;
    dto.profileImageUrl = row.profileImageUrl;
    dto.coverImageUrl = row.coverImageUrl;
    dto.description = row.description;
    dto.mainCategory = row.mainCategory
      ? {
          id: row.mainCategory.id,
          name: row.mainCategory.name,
          slug: row.mainCategory.slug,
          kind: row.mainCategory.kind,
        }
      : null;
    dto.relatedCategories = row.subCategories.map((link) => ({
      id: link.category.id,
      name: link.category.name,
      slug: link.category.slug,
      kind: link.category.kind,
    }));
    dto.contact = {
      contactPersonName: row.contactPersonName,
      designation: row.designation,
      channels: row.channels.map((c) => ({
        id: c.id,
        kind: c.kind,
        countryCode: c.countryCode,
        number: c.number,
        e164: c.e164,
        isVerified: c.isVerified,
        sortOrder: c.sortOrder,
      })),
    };
    dto.businessInformation = {
      ownerName: row.ownerName,
      establishedYear: row.establishedYear,
      employeeRange: row.employeeRange,
      registrationType: row.registrationType,
      languages: row.languages,
    };
    dto.onlinePresence = {
      website: row.website,
      facebook: row.facebook,
      instagram: row.instagram,
      youtube: row.youtube,
      tiktok: row.tiktok,
      x: row.x,
      linkedIn: row.linkedIn,
    };
    return dto;
  }
}

export class ManageBusinessOverviewResponseDto {
  @ApiProperty({ type: ManageBusinessOverviewDto })
  overview: ManageBusinessOverviewDto;

  static fromPrisma(
    row: ManageBusinessOverviewRecord,
  ): ManageBusinessOverviewResponseDto {
    const dto = new ManageBusinessOverviewResponseDto();
    dto.overview = ManageBusinessOverviewDto.fromPrisma(row);
    return dto;
  }
}
