import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';

export const businessAwardItemSelect = {
  id: true,
  title: true,
  awardedBy: true,
  month: true,
  year: true,
  photoUrl: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.BusinessAwardSelect;

export type BusinessAwardItemRecord = Prisma.BusinessAwardGetPayload<{
  select: typeof businessAwardItemSelect;
}>;

export const businessCertificateItemSelect = {
  id: true,
  title: true,
  certifiedBy: true,
  month: true,
  year: true,
  photoUrl: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.BusinessCertificateSelect;

export type BusinessCertificateItemRecord =
  Prisma.BusinessCertificateGetPayload<{
    select: typeof businessCertificateItemSelect;
  }>;

export const businessProfessionalAssociationItemSelect = {
  id: true,
  name: true,
  sortOrder: true,
  createdAt: true,
} satisfies Prisma.BusinessProfessionalAssociationSelect;

export type BusinessProfessionalAssociationItemRecord =
  Prisma.BusinessProfessionalAssociationGetPayload<{
    select: typeof businessProfessionalAssociationItemSelect;
  }>;

export const manageBusinessTrustRecognitionSelect = {
  id: true,
  businessId: true,
  awards: {
    select: businessAwardItemSelect,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
  certificates: {
    select: businessCertificateItemSelect,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
  professionalAssociations: {
    select: businessProfessionalAssociationItemSelect,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.BusinessSelect;

export type ManageBusinessTrustRecognitionRecord = Prisma.BusinessGetPayload<{
  select: typeof manageBusinessTrustRecognitionSelect;
}>;

export class BusinessAwardItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Best Service Provider' })
  title: string;

  @ApiProperty({ example: 'City Business Awards' })
  awardedBy: string;

  @ApiProperty({ example: 8, minimum: 1, maximum: 12 })
  month: number;

  @ApiProperty({ example: 2025 })
  year: number;

  @ApiProperty()
  photoUrl: string;

  @ApiProperty()
  sortOrder: number;

  static fromPrisma(row: BusinessAwardItemRecord): BusinessAwardItemDto {
    const dto = new BusinessAwardItemDto();
    dto.id = row.id;
    dto.title = row.title;
    dto.awardedBy = row.awardedBy;
    dto.month = row.month;
    dto.year = row.year;
    dto.photoUrl = row.photoUrl;
    dto.sortOrder = row.sortOrder;
    return dto;
  }
}

export class BusinessCertificateItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'ISO 9001 Quality Management' })
  title: string;

  @ApiProperty({ example: 'International Standards Organization' })
  certifiedBy: string;

  @ApiProperty({ example: 8, minimum: 1, maximum: 12 })
  month: number;

  @ApiProperty({ example: 2025 })
  year: number;

  @ApiProperty()
  photoUrl: string;

  @ApiProperty()
  sortOrder: number;

  static fromPrisma(
    row: BusinessCertificateItemRecord,
  ): BusinessCertificateItemDto {
    const dto = new BusinessCertificateItemDto();
    dto.id = row.id;
    dto.title = row.title;
    dto.certifiedBy = row.certifiedBy;
    dto.month = row.month;
    dto.year = row.year;
    dto.photoUrl = row.photoUrl;
    dto.sortOrder = row.sortOrder;
    return dto;
  }
}

export class BusinessProfessionalAssociationItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Chartered accountants society' })
  name: string;

  @ApiProperty()
  sortOrder: number;

  static fromPrisma(
    row: BusinessProfessionalAssociationItemRecord,
  ): BusinessProfessionalAssociationItemDto {
    const dto = new BusinessProfessionalAssociationItemDto();
    dto.id = row.id;
    dto.name = row.name;
    dto.sortOrder = row.sortOrder;
    return dto;
  }
}

export class ManageBusinessTrustRecognitionDto {
  @ApiProperty()
  businessId: string;

  @ApiProperty({ type: [BusinessAwardItemDto] })
  awards: BusinessAwardItemDto[];

  @ApiProperty({ type: [BusinessCertificateItemDto] })
  certificates: BusinessCertificateItemDto[];

  @ApiProperty({ type: [BusinessProfessionalAssociationItemDto] })
  professionalAssociations: BusinessProfessionalAssociationItemDto[];

  static fromPrisma(
    row: ManageBusinessTrustRecognitionRecord,
  ): ManageBusinessTrustRecognitionDto {
    const dto = new ManageBusinessTrustRecognitionDto();
    dto.businessId = row.businessId;
    dto.awards = row.awards.map(BusinessAwardItemDto.fromPrisma);
    dto.certificates = row.certificates.map(
      BusinessCertificateItemDto.fromPrisma,
    );
    dto.professionalAssociations = row.professionalAssociations.map(
      BusinessProfessionalAssociationItemDto.fromPrisma,
    );
    return dto;
  }
}

export class ManageBusinessTrustRecognitionResponseDto {
  @ApiProperty({ type: ManageBusinessTrustRecognitionDto })
  trustAndRecognition: ManageBusinessTrustRecognitionDto;

  static fromPrisma(
    row: ManageBusinessTrustRecognitionRecord,
  ): ManageBusinessTrustRecognitionResponseDto {
    const dto = new ManageBusinessTrustRecognitionResponseDto();
    dto.trustAndRecognition =
      ManageBusinessTrustRecognitionDto.fromPrisma(row);
    return dto;
  }
}
