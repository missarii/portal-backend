import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ExploreBusinessListResponseDto } from '../dto/explore-business-card-response.dto';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { ExploreSaveResponseDto } from '../dto/explore-save-response.dto';
import { ExploreApprovedListingsService } from './explore-approved-listings.service';

@Injectable()
export class SavedBusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly approvedListings: ExploreApprovedListingsService,
  ) {}

  list(
    userId: string,
    query: ExplorePageQueryDto,
  ): Promise<ExploreBusinessListResponseDto> {
    return this.approvedListings.listSaved(userId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      userId,
    });
  }

  async save(
    userId: string,
    publicBusinessId: string,
  ): Promise<ExploreSaveResponseDto> {
    const business = await this.findApprovedOrThrow(publicBusinessId);
    await this.prisma.businessSave.upsert({
      where: {
        userId_businessId: { userId, businessId: business.id },
      },
      create: { userId, businessId: business.id },
      update: {},
    });
    return ExploreSaveResponseDto.of(true);
  }

  async unsave(
    userId: string,
    publicBusinessId: string,
  ): Promise<ExploreSaveResponseDto> {
    const business = await this.prisma.business.findUnique({
      where: { businessId: publicBusinessId },
      select: { id: true },
    });
    if (business) {
      await this.prisma.businessSave.deleteMany({
        where: { userId, businessId: business.id },
      });
    }
    return ExploreSaveResponseDto.of(false);
  }

  private async findApprovedOrThrow(publicBusinessId: string): Promise<{
    id: string;
  }> {
    const business = await this.prisma.business.findUnique({
      where: { businessId: publicBusinessId },
      select: { id: true, status: true },
    });
    if (!business || business.status !== BusinessListingStatus.APPROVED) {
      throw new NotFoundException(
        `Approved business "${publicBusinessId}" not found`,
      );
    }
    return { id: business.id };
  }
}
