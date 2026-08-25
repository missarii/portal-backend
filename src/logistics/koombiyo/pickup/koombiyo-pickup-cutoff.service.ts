import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { KOOMBIYO_DISTRICT_MAP } from '../constants/koombiyo-districts.map';

export interface ColomboTime {
  hours: number;
  dayOfWeek: number;
}

@Injectable()
export class KoombiyoPickupCutoffService {
  private readonly logger = new Logger(KoombiyoPickupCutoffService.name);
  private readonly COLOMBO_TIMEZONE = 'Asia/Colombo';

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  getColomboNow(): ColomboTime {
    const now = new Date();
    const hours = Number(
      new Intl.DateTimeFormat('en-US', {
        timeZone: this.COLOMBO_TIMEZONE,
        hour: '2-digit',
        hour12: false,
      }).format(now),
    );

    const dayName = new Intl.DateTimeFormat('en-US', {
      timeZone: this.COLOMBO_TIMEZONE,
      weekday: 'long',
    }).format(now);

    const dayMap: Record<string, number> = {
      Sunday: 0,
      Monday: 1,
      Tuesday: 2,
      Wednesday: 3,
      Thursday: 4,
      Friday: 5,
      Saturday: 6,
    };

    return {
      hours,
      dayOfWeek: dayMap[dayName] ?? 0,
    };
  }

  getColomboDistrictIds(): number[] {
    const raw = this.config.get<string>('KOOMBIYO_COLOMBO_DISTRICTS', '5');
    return raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !isNaN(n));
  }

  getCutoffHour(districtId: number | null | undefined): number {
    const colomboIds = this.getColomboDistrictIds();
    return colomboIds.includes(districtId ?? -1) ? 15 : 12;
  }

  isPickupAllowedNow(districtId: number | null | undefined): boolean {
    const { hours, dayOfWeek } = this.getColomboNow();

    if (dayOfWeek === 0) {
      return false;
    }

    const cutoffHour = this.getCutoffHour(districtId);
    return hours < cutoffHour;
  }

  getNextBusinessDay9AM(fromDate: Date): Date {
    const target = new Date(fromDate);
    target.setUTCDate(target.getUTCDate() + 1);
    target.setUTCHours(3, 30, 0, 0);

    const dayName = new Intl.DateTimeFormat('en-US', {
      timeZone: this.COLOMBO_TIMEZONE,
      weekday: 'long',
    }).format(target);

    if (dayName === 'Sunday') {
      target.setUTCDate(target.getUTCDate() + 1);
    }

    return target;
  }

  getDelayToNextPickup(districtId: number | null | undefined): number {
    const now = new Date();
    const next = this.getNextBusinessDay9AM(now);
    return Math.max(0, next.getTime() - now.getTime());
  }

  async getSellerKoombiyoDistrictId(sellerId: string): Promise<number | null> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      include: {
        addressDetails: {
          include: {
            businessDistrict: true,
            warehouseDistrict: true,
          },
        },
      },
    });

    const addr = seller?.addressDetails;
    if (!addr) {
      return null;
    }

    const district = addr.isWarehouseSameAsBusiness
      ? addr.warehouseDistrict
      : addr.businessDistrict;
    return district?.koombiyoId ?? null;
  }

  async validateSellerAddress(sellerId: string): Promise<void> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      include: {
        addressDetails: {
          include: {
            businessDistrict: true,
            warehouseDistrict: true,
          },
        },
      },
    });

    const addr = seller?.addressDetails;
    if (!addr) {
      throw new Error(
        'Seller has no address details. Please update your warehouse address with map location so we can determine pickup eligibility.',
      );
    }

    const district = addr.isWarehouseSameAsBusiness
      ? addr.warehouseDistrict
      : addr.businessDistrict;
    if (!district?.koombiyoId) {
      throw new Error(
        `Warehouse district is not mapped to Koombiyo. Please update your warehouse address with map location so we can determine pickup eligibility.`,
      );
    }
  }

  getDistrictName(districtId: number | null | undefined): string | null {
    if (districtId == null) return null;
    return KOOMBIYO_DISTRICT_MAP[districtId] ?? null;
  }
}
