import { Injectable } from '@nestjs/common';
import {
  BusinessContactChannelKind,
  BusinessListingStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { isOpenNow } from '../../shared/business-hours';
import {
  ExploreBusinessCardDto,
  ExploreBusinessCardRecord,
  ExploreBusinessListResponseDto,
  exploreBusinessCardSelect,
} from '../dto/explore-business-card-response.dto';

export type ExploreListParams = {
  page: number;
  limit: number;
  userId?: string | null;
};

@Injectable()
export class ExploreApprovedListingsService {
  constructor(private readonly prisma: PrismaService) {}

  async listApproved(
    params: ExploreListParams,
  ): Promise<ExploreBusinessListResponseDto> {
    const where: Prisma.BusinessWhereInput = {
      status: BusinessListingStatus.APPROVED,
    };
    return this.pageApproved(where, { updatedAt: 'desc' }, params);
  }

  async listSaved(
    userId: string,
    params: ExploreListParams,
  ): Promise<ExploreBusinessListResponseDto> {
    const page = params.page;
    const limit = params.limit;
    const skip = (page - 1) * limit;

    const saveWhere: Prisma.BusinessSaveWhereInput = {
      userId,
      business: { status: BusinessListingStatus.APPROVED },
    };

    const [total, saves] = await Promise.all([
      this.prisma.businessSave.count({ where: saveWhere }),
      this.prisma.businessSave.findMany({
        where: saveWhere,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          business: { select: exploreBusinessCardSelect },
        },
      }),
    ]);

    const rows = saves.map((s) => s.business);
    const cards = await this.mapCards(rows, {
      ...params,
      userId,
      savedIds: new Set(rows.map((r) => r.id)),
    });

    return ExploreBusinessListResponseDto.create(cards, page, limit, total);
  }

  private async pageApproved(
    where: Prisma.BusinessWhereInput,
    orderBy: Prisma.BusinessOrderByWithRelationInput,
    params: ExploreListParams,
  ): Promise<ExploreBusinessListResponseDto> {
    const page = params.page;
    const limit = params.limit;
    const skip = (page - 1) * limit;

    const [total, rows] = await Promise.all([
      this.prisma.business.count({ where }),
      this.prisma.business.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: exploreBusinessCardSelect,
      }),
    ]);

    const cards = await this.mapCards(rows, params);
    return ExploreBusinessListResponseDto.create(cards, page, limit, total);
  }

  async listSimilar(
    params: ExploreListParams & {
      excludeInternalId: string;
      mainCategoryId: string | null;
    },
  ): Promise<ExploreBusinessListResponseDto> {
    if (!params.mainCategoryId) {
      return ExploreBusinessListResponseDto.create(
        [],
        params.page,
        params.limit,
        0,
      );
    }
    const where: Prisma.BusinessWhereInput = {
      status: BusinessListingStatus.APPROVED,
      mainCategoryId: params.mainCategoryId,
      id: { not: params.excludeInternalId },
    };
    return this.pageApproved(where, { avgRating: 'desc' }, params);
  }

  private async mapCards(
    rows: ExploreBusinessCardRecord[],
    params: ExploreListParams & { savedIds?: Set<string> },
  ): Promise<ExploreBusinessCardDto[]> {
    const savedIds =
      params.savedIds ??
      (await this.loadSavedIds(
        params.userId,
        rows.map((r) => r.id),
      ));

    const cityIds = [
      ...new Set(
        rows
          .map((r) => r.address?.cityId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const districtIds = [
      ...new Set(
        rows
          .map((r) => r.address?.districtId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const [cities, districts] = await Promise.all([
      cityIds.length
        ? this.prisma.city.findMany({
            where: { id: { in: cityIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as { id: string; name: string }[]),
      districtIds.length
        ? this.prisma.district.findMany({
            where: { id: { in: districtIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as { id: string; name: string }[]),
    ]);

    const cityNameById = new Map(cities.map((c) => [c.id, c.name]));
    const districtNameById = new Map(districts.map((d) => [d.id, d.name]));

    return rows.map((row) => {
      const locationLabel = this.locationLabel(
        row.address,
        cityNameById,
        districtNameById,
      );

      return ExploreBusinessCardDto.fromRecord(row, {
        locationLabel,
        isOpen: isOpenNow(row.hoursDays),
        isSaved: savedIds.has(row.id),
        phoneE164: channelE164(row, BusinessContactChannelKind.MOBILE),
        whatsappE164: channelE164(row, BusinessContactChannelKind.WHATSAPP),
      });
    });
  }

  private async loadSavedIds(
    userId: string | null | undefined,
    businessIds: string[],
  ): Promise<Set<string>> {
    if (!userId || businessIds.length === 0) {
      return new Set();
    }
    const saves = await this.prisma.businessSave.findMany({
      where: { userId, businessId: { in: businessIds } },
      select: { businessId: true },
    });
    return new Set(saves.map((s) => s.businessId));
  }

  private locationLabel(
    address: ExploreBusinessCardRecord['address'],
    cityNameById: Map<string, string>,
    districtNameById: Map<string, string>,
  ): string | null {
    if (!address) {
      return null;
    }
    const cityName = cityNameById.get(address.cityId);
    const districtName = districtNameById.get(address.districtId);
    if (cityName && districtName) {
      return `${cityName}, ${districtName}`;
    }
    return cityName ?? districtName ?? null;
  }
}

function channelE164(
  row: ExploreBusinessCardRecord,
  kind: BusinessContactChannelKind,
): string | null {
  return row.channels.find((c) => c.kind === kind)?.e164 ?? null;
}
