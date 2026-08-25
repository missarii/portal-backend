import { Injectable, NotFoundException } from '@nestjs/common';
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
export class SellerDropoffPointsService {
    constructor(private readonly prisma: PrismaService) {}

    async getDropoffPoints(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                addressDetails: {
                    select: {
                        isWarehouseSameAsBusiness: true,
                        warehouseCityId: true,
                        warehouseDistrictId: true,
                        businessCityId: true,
                        businessDistrictId: true,
                    },
                },
            },
        });

        if (!seller) throw new NotFoundException('Seller not found');

        const all = await this.prisma.koombiyoPickupPoint.findMany({
            where: { isActive: true },
            select: POINT_SELECT,
            orderBy: { name: 'asc' },
        });

        const addr = seller.addressDetails;
        if (!addr) {
            return { suggested: [], others: [], remaining: all };
        }

        const cityId = addr.isWarehouseSameAsBusiness
            ? addr.businessCityId
            : addr.warehouseCityId;
        const districtId = addr.isWarehouseSameAsBusiness
            ? addr.businessDistrictId
            : addr.warehouseDistrictId;

        if (!cityId || !districtId) {
            return { suggested: [], others: [], remaining: all };
        }

        const colomboDistricts = await this.prisma.district.findMany({
            where: { code: { in: ['CMB', 'CMBS'] } },
            select: { id: true },
        });
        const colomboDistrictIds = new Set(colomboDistricts.map((d) => d.id));
        const isColombaSeller = colomboDistrictIds.has(districtId);

        const suggested: typeof all = [];
        const others: typeof all = [];
        const remaining: typeof all = [];

        for (const point of all) {
            if (point.city.id === cityId) {
                suggested.push(point);
            } else if (
                point.district.id === districtId ||
                (isColombaSeller && colomboDistrictIds.has(point.district.id))
            ) {
                others.push(point);
            } else {
                remaining.push(point);
            }
        }

        if (suggested.length === 0 && others.length > 0) {
            return { suggested: [others[0]], others: others.slice(1), remaining };
        }
        return { suggested, others, remaining };
    }
}
