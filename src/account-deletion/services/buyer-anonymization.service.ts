import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashIdentifier } from '../../common/helpers/identifier-hash.helper';

@Injectable()
export class BuyerAnonymizationService {
  private readonly logger = new Logger(BuyerAnonymizationService.name);

  constructor(private prisma: PrismaService) {}

  async anonymize(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) return;

    await this.prisma.$transaction(async (tx) => {
      // Hard delete: Tier 1 PII with no retention need
      await tx.otp.deleteMany({ where: { userId } });
      await tx.userSocialProvider.deleteMany({ where: { userId } });
      await tx.userAddress.deleteMany({ where: { userId } });
      await tx.userProductView.deleteMany({ where: { userId } });
      await tx.searchLog.deleteMany({ where: { userId } });
      await tx.cart.deleteMany({ where: { userId } });

      // Tombstone: null all PII, keep the row for order referential integrity
      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: 'Anonymous',
          email: null,
          mobile: null,
          username: null,
          birthday: null,
          gender: null,
          profilePictureUrl: null,
          passwordHash: null,
          salt: null,
          socialLoginId: null,
          preferences: null,
          mobileVerified: false,
          emailVerified: false,
          whatsappVerified: false,
          whatsappNumber: null,
          pendingEmail: null,
          pendingEmailChangeExpiresAt: null,
          pendingMobile: null,
          pendingMobileChangeExpiresAt: null,
          pendingWhatsapp: null,
          pendingWhatsappChangeExpiresAt: null,
          termsAccepted: false,
          termsAcceptedAt: null,
          status: 'DELETED',
          isAnonymized: true,
          anonymizedAt: new Date(),
          pendingDeletionAt: null,
          scheduledDeletionAt: null,
        },
      });

      // Update DeletedEmailRegistry
      if (user.email) {
        const emailHash = hashIdentifier(user.email);
        const existing = await tx.deletedEmailRegistry.findUnique({
          where: { emailHashHmac: emailHash },
        });

        if (existing) {
          const newCount = existing.deletionCount + 1;
          await tx.deletedEmailRegistry.update({
            where: { emailHashHmac: emailHash },
            data: {
              deletionCount: newCount,
              lastDeletedAt: new Date(),
              blockedAt: newCount >= 3 ? new Date() : existing.blockedAt,
            },
          });
        } else {
          await tx.deletedEmailRegistry.create({
            data: {
              emailHashHmac: emailHash,
              mobileHashHmac: user.mobile ? hashIdentifier(user.mobile) : null,
              deletionCount: 1,
              lastDeletedAt: new Date(),
            },
          });
        }
      } else if (user.mobile) {
        const mobileHash = hashIdentifier(user.mobile);
        const existing = await tx.deletedEmailRegistry.findUnique({
          where: { mobileHashHmac: mobileHash },
        });

        if (existing) {
          const newCount = existing.deletionCount + 1;
          await tx.deletedEmailRegistry.update({
            where: { mobileHashHmac: mobileHash },
            data: {
              deletionCount: newCount,
              lastDeletedAt: new Date(),
              blockedAt: newCount >= 3 ? new Date() : existing.blockedAt,
            },
          });
        } else {
          await tx.deletedEmailRegistry.create({
            data: {
              emailHashHmac: `mobile-only-${mobileHash}`,
              mobileHashHmac: mobileHash,
              deletionCount: 1,
              lastDeletedAt: new Date(),
            },
          });
        }
      }
    });

    this.logger.log(`Buyer ${userId} anonymized successfully`);
  }
}
