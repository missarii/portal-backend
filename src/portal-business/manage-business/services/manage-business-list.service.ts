import { Injectable } from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  ManageBusinessListItemDto,
  ManageBusinessListResponseDto,
  manageBusinessListItemSelect,
} from '../dto/manage-business-list-response.dto';

@Injectable()
export class ManageBusinessListService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /portal-business/manage-business — completed listings owned by the buyer. */
  async listOwned(
    ownerUserId: string,
  ): Promise<ManageBusinessListResponseDto> {
    const rows = await this.prisma.business.findMany({
      where: {
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessListItemSelect,
      orderBy: { updatedAt: 'desc' },
    });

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

    const items = rows.map((row) => {
      let locationLabel: string | null = null;
      if (row.address) {
        const cityName = cityNameById.get(row.address.cityId);
        const districtName = districtNameById.get(row.address.districtId);
        if (cityName && districtName) {
          locationLabel = `${cityName}, ${districtName}`;
        } else if (cityName) {
          locationLabel = cityName;
        } else if (districtName) {
          locationLabel = districtName;
        }
      }
      return ManageBusinessListItemDto.fromPrisma(row, locationLabel);
    });

    return ManageBusinessListResponseDto.fromItems(items);
  }
}
