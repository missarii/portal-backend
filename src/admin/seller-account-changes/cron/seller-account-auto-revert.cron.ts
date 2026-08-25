import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FieldReviewStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class SellerAccountAutoRevertCron {
    private readonly logger = new Logger(SellerAccountAutoRevertCron.name);

    constructor(private readonly prisma: PrismaService) {}

    /**
     * Auto-revert rejected seller account changes after 48-hour window expires.
     * Clears pending fields and resets status so sellers can try again.
     * Runs every 6 hours.
     */
    @Cron('0 */6 * * *')
    async autoRevertExpiredRejectedChanges() {
        const now = new Date();

        try {
            // Find all rejected changes where 48h window has expired
            const expiredChanges = await this.prisma.businessDetails.findMany({
                where: {
                    OR: [
                        // Company Info
                        {
                            pendingCompanyInfoReviewStatus: FieldReviewStatus.REJECTED,
                            pendingCompanyInfoAutoRevertAt: { lt: now },
                        },
                        // PIC
                        {
                            pendingPicReviewStatus: FieldReviewStatus.REJECTED,
                            pendingPicAutoRevertAt: { lt: now },
                        },
                        // Seller Info
                        {
                            pendingSellerInfoReviewStatus: FieldReviewStatus.REJECTED,
                            pendingSellerInfoAutoRevertAt: { lt: now },
                        },
                        // Business Type
                        {
                            pendingBusinessTypeReviewStatus: FieldReviewStatus.REJECTED,
                            pendingBusinessTypeAutoRevertAt: { lt: now },
                        },
                    ],
                },
                include: {
                    seller: {
                        select: {
                            partnerId: true,
                        },
                    },
                },
            });

            if (expiredChanges.length === 0) return;

            this.logger.log(`Found ${expiredChanges.length} seller(s) with expired rejection windows for auto-revert`);

            // Process each seller's expired changes
            for (const bd of expiredChanges) {
                try {
                    const updateData: any = {};

                    // ==================== COMPANY INFO ====================
                    if (
                        bd.pendingCompanyInfoReviewStatus === FieldReviewStatus.REJECTED &&
                        bd.pendingCompanyInfoAutoRevertAt &&
                        bd.pendingCompanyInfoAutoRevertAt < now
                    ) {
                        updateData.pendingLegalName = null;
                        updateData.pendingLegalForm = null;
                        updateData.pendingBusinessRegistrationNumber = null;
                        updateData.pendingBusinessRegistrationCertUrl = null;
                        updateData.pendingCompanyInfoSubmittedAt = null;
                        updateData.pendingCompanyInfoReviewStatus = null;
                        updateData.pendingCompanyInfoReviewReasons = [];
                        updateData.pendingCompanyInfoCustomReason = null;
                        updateData.pendingCompanyInfoReviewedAt = null;
                        updateData.pendingCompanyInfoReviewedBy = null;
                        updateData.pendingCompanyInfoAutoRevertAt = null;
                        updateData.pendingCompanyInfoFieldDecisions = null;

                        this.logger.log(`Auto-reverted COMPANY_INFO for seller ${bd.seller.partnerId}`);
                    }

                    // ==================== PIC ====================
                    if (
                        bd.pendingPicReviewStatus === FieldReviewStatus.REJECTED &&
                        bd.pendingPicAutoRevertAt &&
                        bd.pendingPicAutoRevertAt < now
                    ) {
                        updateData.pendingPicFullName = null;
                        updateData.pendingPicIdType = null;
                        updateData.pendingPicNicNumber = null;
                        updateData.pendingPicPassportNumber = null;
                        updateData.pendingPicNicFrontUrl = null;
                        updateData.pendingPicNicBackUrl = null;
                        updateData.pendingPicPassportUrl = null;
                        updateData.pendingPicSubmittedAt = null;
                        updateData.pendingPicReviewStatus = null;
                        updateData.pendingPicReviewReasons = [];
                        updateData.pendingPicCustomReason = null;
                        updateData.pendingPicReviewedAt = null;
                        updateData.pendingPicReviewedBy = null;
                        updateData.pendingPicAutoRevertAt = null;
                        updateData.pendingPicFieldDecisions = null;

                        this.logger.log(`Auto-reverted PIC for seller ${bd.seller.partnerId}`);
                    }

                    // ==================== SELLER INFO ====================
                    if (
                        bd.pendingSellerInfoReviewStatus === FieldReviewStatus.REJECTED &&
                        bd.pendingSellerInfoAutoRevertAt &&
                        bd.pendingSellerInfoAutoRevertAt < now
                    ) {
                        updateData.pendingSellerFullName = null;
                        updateData.pendingSellerIdType = null;
                        updateData.pendingSellerNicNumber = null;
                        updateData.pendingSellerPassportNumber = null;
                        updateData.pendingSellerNicFrontUrl = null;
                        updateData.pendingSellerNicBackUrl = null;
                        updateData.pendingSellerPassportUrl = null;
                        updateData.pendingSellerInfoSubmittedAt = null;
                        updateData.pendingSellerInfoReviewStatus = null;
                        updateData.pendingSellerInfoReviewReasons = [];
                        updateData.pendingSellerInfoCustomReason = null;
                        updateData.pendingSellerInfoReviewedAt = null;
                        updateData.pendingSellerInfoReviewedBy = null;
                        updateData.pendingSellerInfoAutoRevertAt = null;
                        updateData.pendingSellerInfoFieldDecisions = null;

                        this.logger.log(`Auto-reverted SELLER_INFO for seller ${bd.seller.partnerId}`);
                    }

                    // ==================== BUSINESS TYPE ====================
                    if (
                        bd.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED &&
                        bd.pendingBusinessTypeAutoRevertAt &&
                        bd.pendingBusinessTypeAutoRevertAt < now
                    ) {
                        updateData.pendingBusinessType = null;
                        updateData.pendingBusinessTypeWhatsappNumber = null;
                        updateData.pendingBusinessTypeSubmittedAt = null;
                        updateData.pendingBusinessTypeReviewStatus = null;
                        updateData.pendingBusinessTypeReviewReasons = [];
                        updateData.pendingBusinessTypeCustomReason = null;
                        updateData.pendingBusinessTypeReviewedAt = null;
                        updateData.pendingBusinessTypeReviewedBy = null;
                        updateData.pendingBusinessTypeAutoRevertAt = null;
                        updateData.pendingBusinessTypeFieldDecisions = null;

                        this.logger.log(`Auto-reverted BUSINESS_TYPE for seller ${bd.seller.partnerId}`);
                    }

                    // Only update if there are changes
                    if (Object.keys(updateData).length > 0) {
                        await this.prisma.businessDetails.update({
                            where: { id: bd.id },
                            data: updateData,
                        });
                    }
                } catch (err) {
                    this.logger.error(
                        `Failed to auto-revert changes for seller ${bd.seller.partnerId}: ${(err as Error).message}`,
                    );
                }
            }

            // ==================== BANK DETAILS ====================
            const expiredBankDetails = await this.prisma.bankDetails.findMany({
                where: {
                    pendingBankDetailsReviewStatus: FieldReviewStatus.REJECTED,
                    pendingBankDetailsAutoRevertAt: { lt: now },
                },
                include: {
                    seller: {
                        select: {
                            partnerId: true,
                        },
                    },
                },
            });

            for (const bd of expiredBankDetails) {
                try {
                    await this.prisma.bankDetails.update({
                        where: { id: bd.id },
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

                    this.logger.log(`Auto-reverted BANK_DETAILS for seller ${bd.seller.partnerId}`);
                } catch (err) {
                    this.logger.error(
                        `Failed to auto-revert bank details for seller ${bd.seller.partnerId}: ${(err as Error).message}`,
                    );
                }
            }

            // ==================== STORE NAME ====================
            const expiredStoreNames = await this.prisma.store.findMany({
                where: {
                    pendingStoreNameReviewStatus: FieldReviewStatus.REJECTED,
                    pendingStoreNameAutoRevertAt: { lt: now },
                },
                include: {
                    seller: {
                        select: {
                            partnerId: true,
                        },
                    },
                },
            });

            for (const store of expiredStoreNames) {
                try {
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
                        },
                    });

                    this.logger.log(`Auto-reverted STORE_NAME for seller ${store.seller.partnerId}`);
                } catch (err) {
                    this.logger.error(
                        `Failed to auto-revert store name for seller ${store.seller.partnerId}: ${(err as Error).message}`,
                    );
                }
            }

            // ==================== ADDRESS DETAILS ====================
            const expiredAddressDetails = await this.prisma.sellerAddressDetails.findMany({
                where: {
                    pendingAddressReviewStatus: FieldReviewStatus.REJECTED,
                    pendingAddressAutoRevertAt: { lt: now },
                },
                include: {
                    seller: {
                        select: {
                            partnerId: true,
                        },
                    },
                },
            });

            for (const addr of expiredAddressDetails) {
                try {
                    await this.prisma.sellerAddressDetails.update({
                        where: { id: addr.id },
                        data: {
                            pendingBusinessContactName: null,
                            pendingBusinessContactNumber: null,
                            pendingBusinessAddressLine1: null,
                            pendingBusinessAddressLine2: null,
                            pendingBusinessLatitude: null,
                            pendingBusinessLongitude: null,
                            pendingBusinessCountryId: null,
                            pendingBusinessProvinceId: null,
                            pendingBusinessDistrictId: null,
                            pendingBusinessCityId: null,

                            pendingIsWarehouseSameAsBusiness: null,
                            pendingWarehouseContactName: null,
                            pendingWarehouseContactNumber: null,
                            pendingWarehouseAddressLine1: null,
                            pendingWarehouseAddressLine2: null,
                            pendingWarehouseLatitude: null,
                            pendingWarehouseLongitude: null,
                            pendingWarehouseCountryId: null,
                            pendingWarehouseProvinceId: null,
                            pendingWarehouseDistrictId: null,
                            pendingWarehouseCityId: null,

                            pendingIsReturnSameAsBusiness: null,
                            pendingReturnContactName: null,
                            pendingReturnContactNumber: null,
                            pendingReturnAddressLine1: null,
                            pendingReturnAddressLine2: null,
                            pendingReturnLatitude: null,
                            pendingReturnLongitude: null,
                            pendingReturnCountryId: null,
                            pendingReturnProvinceId: null,
                            pendingReturnDistrictId: null,
                            pendingReturnCityId: null,

                            pendingAddressReviewStatus: null,
                            pendingAddressRejectReasonId: null,
                            pendingAddressCustomReason: null,
                            pendingAddressSubmittedAt: null,
                            pendingAddressReviewedAt: null,
                            pendingAddressReviewedBy: null,
                            pendingAddressAutoRevertAt: null,
                        },
                    });

                    this.logger.log(`Auto-reverted ADDRESS_DETAILS for seller ${addr.seller.partnerId}`);
                } catch (err) {
                    this.logger.error(
                        `Failed to auto-revert address details for seller ${addr.seller.partnerId}: ${(err as Error).message}`,
                    );
                }
            }
        } catch (err) {
            this.logger.error(`Auto-revert cron failed: ${(err as Error).message}`);
        }
    }
}
