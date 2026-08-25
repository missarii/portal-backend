import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ListOfferingCatalogQueryDto } from '../dto/list-offering-catalog-query.dto';
import {
  BusinessOfferingCatalogResponseDto,
  ManageBusinessOfferingsRecord,
  ManageBusinessOfferingsResponseDto,
  manageBusinessOfferingsSelect,
} from '../dto/manage-business-offerings-response.dto';
import { UpdateOfferingsDto } from '../dto/update-offerings.dto';

@Injectable()
export class ManageBusinessOfferingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOfferings(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessOfferingsResponseDto> {
    const row = await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    return ManageBusinessOfferingsResponseDto.fromPrisma(row);
  }

  async getCatalog(
    ownerUserId: string,
    businessId: string,
    query: ListOfferingCatalogQueryDto,
  ): Promise<BusinessOfferingCatalogResponseDto> {
    await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    const search = query.q?.trim();
    const rows = await this.prisma.businessOffering.findMany({
      where: {
        isActive: true,
        ...(query.kind ? { kind: query.kind } : {}),
        ...(search
          ? { name: { contains: search, mode: 'insensitive' as const } }
          : {}),
      },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        iconKey: true,
        kind: true,
      },
    });
    return BusinessOfferingCatalogResponseDto.fromPrisma(rows);
  }

  async updateOfferings(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOfferingsDto,
  ): Promise<ManageBusinessOfferingsResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const uniqueIds = [...new Set(dto.offeringIds)];
    if (uniqueIds.length > 0) {
      const found = await this.prisma.businessOffering.findMany({
        where: { id: { in: uniqueIds }, isActive: true },
        select: { id: true },
      });
      if (found.length !== uniqueIds.length) {
        throw new BadRequestException(
          'One or more offeringIds are invalid or inactive',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessOfferingLink.deleteMany({
        where: { businessId: business.id },
      });
      if (uniqueIds.length > 0) {
        await tx.businessOfferingLink.createMany({
          data: uniqueIds.map((offeringId) => ({
            businessId: business.id,
            offeringId,
          })),
        });
      }
    });

    return this.getOfferings(ownerUserId, businessId);
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessOfferingsRecord> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessOfferingsSelect,
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }
}
