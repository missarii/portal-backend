import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashIdentifier } from '../../common/helpers/identifier-hash.helper';

@Injectable()
export class SellerAnonymizationService {
  private readonly logger = new Logger(SellerAnonymizationService.name);

  constructor(private prisma: PrismaService) {}

  async anonymize(sellerId: string): Promise<void> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { id: true, partnerId: true, email: true, mobile: true },
    });
    if (!seller) return;

    await this.prisma.$transaction(async (tx) => {
      // Hard delete: OTPs and verification records (no retention need)
      await tx.sellerOtp.deleteMany({ where: { sellerId } });
      await tx.sellerVerification.deleteMany({ where: { sellerId } });

      // Soft-delete all active products
      await tx.product.updateMany({
        where: { sellerId, status: { notIn: ['DELETED'] } },
        data: { status: 'DELETED' },
      });

      // Anonymize BusinessDetails PII (keep row for audit trail)
      const businessDetails = await tx.businessDetails.findUnique({ where: { sellerId } });
      if (businessDetails) {
        await tx.businessDetails.update({
          where: { sellerId },
          data: {
            sellerFullName: null,
            sellerNicNumber: null,
            sellerPassportNumber: null,
            sellerNicFrontUrl: null,
            sellerNicBackUrl: null,
            sellerPassportUrl: null,
            sellerWhatsappNumber: null,
            legalName: null,
            businessRegistrationNumber: null,
            businessRegistrationCertUrl: null,
            picFullName: null,
            picNicNumber: null,
            picPassportNumber: null,
            picNicFrontUrl: null,
            picNicBackUrl: null,
            picPassportUrl: null,
            businessWhatsappNumber: null,
            pendingLegalName: null,
            pendingBusinessRegistrationNumber: null,
            pendingPicFullName: null,
            pendingPicNicNumber: null,
            pendingPicPassportNumber: null,
            pendingSellerFullName: null,
            pendingSellerNicNumber: null,
            pendingSellerPassportNumber: null,
          },
        });
      }

      // Anonymize BankDetails PII
      const bankDetails = await tx.bankDetails.findUnique({ where: { sellerId } });
      if (bankDetails) {
        await tx.bankDetails.update({
          where: { sellerId },
          data: {
            accountHolderName: null,
            accountNumber: null,
            bankStatementUrl: null,
            pendingAccountHolderName: null,
            pendingAccountNumber: null,
          },
        });
      }

      // Anonymize Store (tombstone — keep storeId for order history reference)
      const store = await tx.store.findUnique({ where: { sellerId } });
      if (store) {
        await tx.store.update({
          where: { sellerId },
          data: {
            storeName: 'Deleted Store',
            storeNameLower: 'deleted store',
            description: null,
            logo: null,
            banner: null,
            url: null,
            status: 'DISABLED',
          },
        });
      }

      // Tombstone the SellerAccount — placeholder values for non-nullable fields
      await tx.sellerAccount.update({
        where: { id: sellerId },
        data: {
          email: `deleted-${seller.partnerId}@portal.invalid`,
          mobile: `DELETED-${seller.id.substring(0, 10)}`,
          passwordHash: '$2b$10$invalidhashplaceholderXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
          salt: 'DELETED',
          socialLoginId: null,
          pendingEmail: null,
          pendingEmailChangeExpiresAt: null,
          pendingMobile: null,
          pendingMobileChangeExpiresAt: null,
          claimedBy: null,
          claimedByName: null,
          claimedAt: null,
          status: 'DELETED',
          isAnonymized: true,
          anonymizedAt: new Date(),
          pendingDeletionAt: null,
          scheduledDeletionAt: null,
        },
      });

      // Update DeletedEmailRegistry
      const emailHash = hashIdentifier(seller.email);
      const mobileHash = hashIdentifier(seller.mobile);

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
            mobileHashHmac: mobileHash,
            deletionCount: 1,
            lastDeletedAt: new Date(),
          },
        });
      }
    });

    this.logger.log(`Seller ${sellerId} anonymized successfully`);
  }
}
