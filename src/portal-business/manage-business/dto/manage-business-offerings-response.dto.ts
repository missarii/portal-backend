import { ApiProperty } from '@nestjs/swagger';
import { BusinessOfferingKind, Prisma } from '@prisma/client';
import { ProfileOfferingItemDto } from '../../business-profile/dto/profile-offering-item.dto';

export const manageBusinessOfferingsSelect = {
  id: true,
  businessId: true,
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
} satisfies Prisma.BusinessSelect;

export type ManageBusinessOfferingsRecord = Prisma.BusinessGetPayload<{
  select: typeof manageBusinessOfferingsSelect;
}>;

export class ManageBusinessOfferingsDto {
  @ApiProperty()
  businessId: string;

  @ApiProperty({ type: [ProfileOfferingItemDto] })
  services: ProfileOfferingItemDto[];

  @ApiProperty({ type: [ProfileOfferingItemDto] })
  foodFeatures: ProfileOfferingItemDto[];

  static fromPrisma(
    row: ManageBusinessOfferingsRecord,
  ): ManageBusinessOfferingsDto {
    const dto = new ManageBusinessOfferingsDto();
    dto.businessId = row.businessId;
    const active = row.offeringLinks
      .filter((link) => link.offering.isActive)
      .sort((a, b) => a.offering.sortOrder - b.offering.sortOrder)
      .map((link) => ProfileOfferingItemDto.fromPrisma(link.offering));
    dto.services = active.filter(
      (item) => item.kind === BusinessOfferingKind.SERVICE,
    );
    dto.foodFeatures = active.filter(
      (item) => item.kind === BusinessOfferingKind.FOOD,
    );
    return dto;
  }
}

export class ManageBusinessOfferingsResponseDto {
  @ApiProperty({ type: ManageBusinessOfferingsDto })
  offerings: ManageBusinessOfferingsDto;

  static fromPrisma(
    row: ManageBusinessOfferingsRecord,
  ): ManageBusinessOfferingsResponseDto {
    const dto = new ManageBusinessOfferingsResponseDto();
    dto.offerings = ManageBusinessOfferingsDto.fromPrisma(row);
    return dto;
  }
}

export class BusinessOfferingCatalogResponseDto {
  @ApiProperty({ type: [ProfileOfferingItemDto] })
  offerings: ProfileOfferingItemDto[];

  static fromPrisma(
    rows: {
      id: string;
      code: string;
      name: string;
      iconKey: string;
      kind: BusinessOfferingKind;
    }[],
  ): BusinessOfferingCatalogResponseDto {
    const dto = new BusinessOfferingCatalogResponseDto();
    dto.offerings = rows.map(ProfileOfferingItemDto.fromPrisma);
    return dto;
  }
}
