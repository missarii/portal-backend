import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class BusinessInternalService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Deletes Portal Business listing(s) owned by the buyer with this email.
   * When `businessId` is provided, deletes that one listing only.
   * Otherwise deletes all listings for the buyer.
   * Cascades hours, channels, address, and subcategory links.
   * Does not delete the User account.
   */
  async resetBusinessByEmail(email: string, businessId?: string) {
    const normalized = decodeURIComponent(email).trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: normalized, mode: 'insensitive' } },
      select: { id: true, userId: true, email: true },
    });

    if (!user) {
      throw new NotFoundException(`Buyer with email "${normalized}" not found`);
    }

    const where = {
      ownerUserId: user.id,
      ...(businessId ? { businessId } : {}),
    };

    const businesses = await this.prisma.business.findMany({
      where,
      select: {
        id: true,
        businessId: true,
        name: true,
        status: true,
        registrationStep: true,
      },
    });

    if (businesses.length === 0) {
      throw new NotFoundException(
        businessId
          ? `No Portal Business listing "${businessId}" for email "${normalized}"`
          : `No Portal Business listing for email "${normalized}"`,
      );
    }

    await this.prisma.business.deleteMany({
      where: { id: { in: businesses.map((b) => b.id) } },
    });

    return {
      message:
        businesses.length === 1
          ? 'Portal Business listing reset successfully'
          : `Portal Business listings reset successfully (${businesses.length})`,
      deleted: businesses.map((business) => ({
        id: business.id,
        businessId: business.businessId,
        name: business.name,
        status: business.status,
        registrationStep: business.registrationStep,
      })),
      owner: {
        id: user.id,
        userId: user.userId,
        email: user.email,
      },
    };
  }
}
