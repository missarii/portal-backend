import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../prisma/prisma.service';
import { BusinessType, FieldReviewStatus } from '@prisma/client';

/**
 * Seller Pending Changes Auto-Revert Service
 * Automatically reverts rejected pending changes after 48-hour resubmission window
 *
 * Schedule: Runs every day at 3:00 AM (server time)
 * Purpose: Clears rejected changes that have exceeded the 48-hour resubmission window
 */
@Injectable()
export class SellerPendingChangesAutoRevertService {
    private readonly logger = new Logger(SellerPendingChangesAutoRevertService.name);

    constructor(private prisma: PrismaService) {}

    /**
     * Cron job that runs daily at 3:00 AM
     * Clears all rejected pending changes that have exceeded 48-hour window
     */
    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async autoRevertExpiredRejections() {
        this.logger.log('Starting auto-revert of expired rejected changes...');

        const now = new Date();
        let totalReverted = 0;

        try {
            // 1. Auto-revert store name changes
            const expiredStoreNames = await this.prisma.store.findMany({
                where: {
                    pendingStoreNameReviewStatus: FieldReviewStatus.REJECTED,
                    pendingStoreNameAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const store of expiredStoreNames) {
                // Atomic group revert: clear ALL pending fields (approved ones were never applied to live)
                await this.prisma.store.update({
                    where: { id: store.id },
                    data: {
                        pendingStoreName: null,
                        pendingStoreNameUrl: null,
                        pendingStoreNameOriginalName: null,
                        pendingStoreNameSubmittedAt: null,
                        pendingStoreNameReviewStatus: null,
                        pendingStoreNameReviewReasons: [],
                        pendingStoreNameCustomReason: null,
                        pendingStoreNameReviewedAt: null,
                        pendingStoreNameReviewedBy: null,
                        pendingStoreNameAutoRevertAt: null,
                        pendingStoreNameFieldDecisions: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted store name change for ${store.seller.partnerId}`);
            }

            // 2. Auto-revert company info changes
            const expiredCompanyInfo = await this.prisma.businessDetails.findMany({
                where: {
                    pendingCompanyInfoReviewStatus: FieldReviewStatus.REJECTED,
                    pendingCompanyInfoAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const bd of expiredCompanyInfo) {
                // Atomic group revert: clear ALL pending fields (approved ones were never applied to live)
                await this.prisma.businessDetails.update({
                    where: { id: bd.id },
                    data: {
                        pendingLegalName: null,
                        pendingLegalForm: null,
                        pendingBusinessRegistrationNumber: null,
                        pendingBusinessRegistrationCertUrl: null,
                        pendingCompanyInfoSubmittedAt: null,
                        pendingCompanyInfoReviewStatus: null,
                        pendingCompanyInfoReviewReasons: [],
                        pendingCompanyInfoCustomReason: null,
                        pendingCompanyInfoReviewedAt: null,
                        pendingCompanyInfoReviewedBy: null,
                        pendingCompanyInfoAutoRevertAt: null,
                        pendingCompanyInfoFieldDecisions: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted company info change for ${bd.seller.partnerId}`);
            }

            // 3. Auto-revert PIC changes
            const expiredPic = await this.prisma.businessDetails.findMany({
                where: {
                    pendingPicReviewStatus: FieldReviewStatus.REJECTED,
                    pendingPicAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const bd of expiredPic) {
                // Atomic group revert: clear ALL pending fields (approved ones were never applied to live)
                await this.prisma.businessDetails.update({
                    where: { id: bd.id },
                    data: {
                        pendingPicFullName: null,
                        pendingPicIdType: null,
                        pendingPicNicNumber: null,
                        pendingPicPassportNumber: null,
                        pendingPicNicFrontUrl: null,
                        pendingPicNicBackUrl: null,
                        pendingPicPassportUrl: null,
                        pendingPicSubmittedAt: null,
                        pendingPicReviewStatus: null,
                        pendingPicReviewReasons: [],
                        pendingPicCustomReason: null,
                        pendingPicReviewedAt: null,
                        pendingPicReviewedBy: null,
                        pendingPicAutoRevertAt: null,
                        pendingPicFieldDecisions: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted PIC change for ${bd.seller.partnerId}`);
            }

            // 4. Auto-revert seller info changes
            const expiredSellerInfo = await this.prisma.businessDetails.findMany({
                where: {
                    pendingSellerInfoReviewStatus: FieldReviewStatus.REJECTED,
                    pendingSellerInfoAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const bd of expiredSellerInfo) {
                // Atomic group revert: clear ALL pending fields (approved ones were never applied to live)
                await this.prisma.businessDetails.update({
                    where: { id: bd.id },
                    data: {
                        pendingSellerFullName: null,
                        pendingSellerIdType: null,
                        pendingSellerNicNumber: null,
                        pendingSellerPassportNumber: null,
                        pendingSellerNicFrontUrl: null,
                        pendingSellerNicBackUrl: null,
                        pendingSellerPassportUrl: null,
                        pendingSellerInfoSubmittedAt: null,
                        pendingSellerInfoReviewStatus: null,
                        pendingSellerInfoReviewReasons: [],
                        pendingSellerInfoCustomReason: null,
                        pendingSellerInfoReviewedAt: null,
                        pendingSellerInfoReviewedBy: null,
                        pendingSellerInfoAutoRevertAt: null,
                        pendingSellerInfoFieldDecisions: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted seller info change for ${bd.seller.partnerId}`);
            }

            // 5. Auto-revert business type changes
            const expiredBusinessType = await this.prisma.businessDetails.findMany({
                where: {
                    pendingBusinessTypeReviewStatus: FieldReviewStatus.REJECTED,
                    pendingBusinessTypeAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const bd of expiredBusinessType) {
                await this.prisma.businessDetails.update({
                    where: { id: bd.id },
                    data: {
                        // Revert businessType back to LOCAL_SELLER (was set to COMPANY on submission)
                        businessType: BusinessType.LOCAL_SELLER,
                        pendingBusinessType: null,
                        pendingBusinessTypeSubmittedAt: null,
                        pendingBusinessTypeReviewStatus: null,
                        pendingBusinessTypeReviewReasons: [],
                        pendingBusinessTypeCustomReason: null,
                        pendingBusinessTypeReviewedAt: null,
                        pendingBusinessTypeReviewedBy: null,
                        pendingBusinessTypeAutoRevertAt: null,
                        pendingBusinessTypeFieldDecisions: null,
                        // Clear the pending WhatsApp — seller returns to LOCAL_SELLER state
                        // sellerWhatsappNumber is untouched (was never cleared until final approval)
                        pendingBusinessTypeWhatsappNumber: null,
                        // Clear any leftover auth window
                        businessTypeChangeAuthExpiresAt: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted business type change for ${bd.seller.partnerId}`);
            }

            // 6. Auto-revert bank details changes
            const expiredBankDetails = await this.prisma.bankDetails.findMany({
                where: {
                    pendingBankDetailsReviewStatus: FieldReviewStatus.REJECTED,
                    pendingBankDetailsAutoRevertAt: { lte: now },
                },
                include: {
                    seller: {
                        select: { partnerId: true },
                    },
                },
            });

            for (const bankDet of expiredBankDetails) {
                // Atomic group revert: clear ALL pending fields (approved ones were never applied to live)
                await this.prisma.bankDetails.update({
                    where: { id: bankDet.id },
                    data: {
                        pendingAccountHolderName: null,
                        pendingAccountNumber: null,
                        pendingBankId: null,
                        pendingBranchId: null,
                        pendingBankStatementUrl: null,
                        pendingBankDetailsSubmittedAt: null,
                        pendingBankDetailsReviewStatus: null,
                        pendingBankDetailsReviewReasons: [],
                        pendingBankDetailsCustomReason: null,
                        pendingBankDetailsReviewedAt: null,
                        pendingBankDetailsReviewedBy: null,
                        pendingBankDetailsAutoRevertAt: null,
                        pendingBankDetailsFieldDecisions: null,
                    },
                });
                totalReverted++;
                this.logger.log(`Auto-reverted bank details change for ${bankDet.seller.partnerId}`);
            }

            this.logger.log(`Auto-revert completed: ${totalReverted} changes reverted`);
        } catch (error) {
            this.logger.error('Error during auto-revert:', error.stack);
        }
    }
}
