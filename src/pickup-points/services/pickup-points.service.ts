import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const POINT_SELECT = {
    id: true,
    name: true,
    address: true,
    phoneNumbers: true,
    googleMapsUrl: true,
    weekdayHours: true,
    saturdayHours: true,
    district: { select: { id: true, name: true } },
    city: { select: { id: true, name: true } },
} as const;

@Injectable()
export class PickupPointsService {
    constructor(private readonly prisma: PrismaService) {}

    async getPickupPoints(userId: string) {
        // Fetch buyer's default delivery address (if any)
        const defaultAddress = await this.prisma.userAddress.findFirst({
            where: { userId, isDefault: true },
            select: { cityId: true, districtId: true },
        });

        // Fetch all active Koombiyo pickup points
        const all = await this.prisma.koombiyoPickupPoint.findMany({
            where: { isActive: true },
            select: POINT_SELECT,
            orderBy: { name: 'asc' },
        });

        if (!defaultAddress) {
            return { suggested: [], others: [], remaining: all };
        }

        const { cityId, districtId } = defaultAddress;

        // CMB (Colombo) and CMBS (Colombo Suburbs) are the same metro area —
        // treat both as neighbours so their branches appear in each other's "others" group.
        const colomboDistricts = await this.prisma.district.findMany({
            where: { code: { in: ['CMB', 'CMBS'] } },
            select: { id: true },
        });
        const colomboDistrictIds = new Set(colomboDistricts.map((d) => d.id));
        const isColomboBuyer = colomboDistrictIds.has(districtId);

        const suggested: typeof all = [];
        const others: typeof all = [];
        const remaining: typeof all = [];

        for (const point of all) {
            if (point.city.id === cityId) {
                suggested.push(point);
            } else if (
                point.district.id === districtId ||
                (isColomboBuyer && colomboDistrictIds.has(point.district.id))
            ) {
                others.push(point);
            } else {
                remaining.push(point);
            }
        }

        return { suggested, others, remaining };
    }
}
