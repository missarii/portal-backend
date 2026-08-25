import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

export type ApprovedListingRef = {
  id: string;
  businessId: string;
  ownerUserId: string;
  mainCategoryId: string | null;
};

@Injectable()
export class BusinessProfileListingService {
  constructor(private readonly prisma: PrismaService) {}

  async requireApproved(businessId: string): Promise<ApprovedListingRef> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        status: BusinessListingStatus.APPROVED,
      },
      select: {
        id: true,
        businessId: true,
        ownerUserId: true,
        mainCategoryId: true,
      },
    });
    if (!row) {
      throw new NotFoundException(`Business "${businessId}" not found`);
    }
    return row;
  }
}
