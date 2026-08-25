import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { UpdateSellerInfoDto } from '../dto/update-seller-info.dto';
import {
    SellerInfoResponseDto,
    SellerInfoReviewInfo,
} from '../dto/seller-info-response.dto';
import { BusinessType, FieldReviewStatus, IdType } from '@prisma/client';

@Injectable()
export class SellerInfoService {
    private readonly logger = new Logger(SellerInfoService.name);
    private readonly UPDATE_RESTRICTION_HOURS = 24;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
    ) {}

    /**
     * Get current seller info with pending status
     */
    async getSellerInfo(sellerId: string): Promise<SellerInfoResponseDto> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            include: {
                seller: {
                    select: {
                        partnerId: true,
                        store: {
                            select: {
                                storeId: true,
                            },
                        },
                    },
                },
            },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        // Only LOCAL_SELLER can use this endpoint
        if (businessDetails.businessType !== BusinessType.LOCAL_SELLER) {
            throw new ForbiddenException(
                'This endpoint is only for LOCAL_SELLER business type',
            );
        }

        return await this.mapToSellerInfoResponse(businessDetails);
    }

    /**
     * Submit seller info update for admin review
     */
    async updateSellerInfo(
        sellerId: string,
        dto: UpdateSellerInfoDto,
        files?: {
            sellerNicFront?: Express.Multer.File[];
            sellerNicBack?: Express.Multer.File[];
            sellerPassport?: Express.Multer.File[];
        },
    ): Promise<{
        success: boolean;
        message: string;
        data: SellerInfoResponseDto;
    }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        // Only LOCAL_SELLER can update seller info
        if (businessDetails.businessType !== BusinessType.LOCAL_SELLER) {
            throw new ForbiddenException(
                'Seller info can only be updated for LOCAL_SELLER business type',
            );
        }

        // Check if there's already a pending change
        if (
            businessDetails.pendingSellerInfoReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            throw new BadRequestException(
                'You already have a pending seller info change awaiting admin review',
            );
        }

        // Check 24-hour restriction (only if not first update and not resubmitting after rejection)
        if (
            businessDetails.sellerInfoLastUpdatedAt &&
            businessDetails.pendingSellerInfoReviewStatus !==
                FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter =
                businessDetails.sellerInfoCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `Seller info can only be updated once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can update again in ${hoursRemaining} hours.`,
                );
            }
        }

        // Get partnerId for S3 uploads
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { partnerId: true },
        });

        // Upload files — clear docs for the other ID type to avoid stale URLs on resubmission
        let nicFrontUrl: string | null = null;
        let nicBackUrl: string | null = null;
        let passportUrl: string | null = null;

        if (dto.sellerIdType === IdType.NIC) {
            // Keep existing pending NIC docs if no new file uploaded; passport cleared
            nicFrontUrl = businessDetails.pendingSellerNicFrontUrl ?? null;
            nicBackUrl = businessDetails.pendingSellerNicBackUrl ?? null;
            if (files?.sellerNicFront?.[0]) {
                nicFrontUrl = await this.s3Service.uploadNicFront(
                    files.sellerNicFront[0],
                    seller!.partnerId,
                );
            }
            if (files?.sellerNicBack?.[0]) {
                nicBackUrl = await this.s3Service.uploadNicBack(
                    files.sellerNicBack[0],
                    seller!.partnerId,
                );
            }
        } else if (dto.sellerIdType === IdType.PASSPORT) {
            // Keep existing pending passport doc if no new file uploaded; NIC docs cleared
            passportUrl = businessDetails.pendingSellerPassportUrl ?? null;
            if (files?.sellerPassport?.[0]) {
                passportUrl = await this.s3Service.uploadPassport(
                    files.sellerPassport[0],
                    seller!.partnerId,
                );
            }
        }

        // Create pending change
        const updated = await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                pendingSellerFullName: dto.sellerFullName,
                pendingSellerIdType: dto.sellerIdType,
                pendingSellerNicNumber:
                    dto.sellerIdType === IdType.NIC ? dto.sellerNicNumber : null,
                pendingSellerPassportNumber:
                    dto.sellerIdType === IdType.PASSPORT
                        ? dto.sellerPassportNumber
                        : null,
                pendingSellerNicFrontUrl: nicFrontUrl,
                pendingSellerNicBackUrl: nicBackUrl,
                pendingSellerPassportUrl: passportUrl,
                pendingSellerInfoSubmittedAt: new Date(),
                pendingSellerInfoReviewStatus: FieldReviewStatus.PENDING,
                // Clear rejection info if resubmitting
                pendingSellerInfoReviewReasons: [],
                pendingSellerInfoCustomReason: null,
                pendingSellerInfoReviewedAt: null,
                pendingSellerInfoReviewedBy: null,
                pendingSellerInfoAutoRevertAt: null,
            },
            include: {
                seller: {
                    select: {
                        partnerId: true,
                        store: {
                            select: {
                                storeId: true,
                            },
                        },
                    },
                },
            },
        });

        this.logger.log(
            `Seller info update submitted for review: ${updated.seller.partnerId}`,
        );

        return {
            success: true,
            message: 'Seller info change submitted for admin review',
            data: await this.mapToSellerInfoResponse(updated),
        };
    }

    /**
     * Map BusinessDetails to SellerInfoResponseDto
     */
    private async mapToSellerInfoResponse(businessDetails: any): Promise<SellerInfoResponseDto> {
        const now = new Date();
        const canUpdateAfter = businessDetails.sellerInfoCanUpdateAfter;
        const canUpdateByTime = !canUpdateAfter || now >= canUpdateAfter;

        // Determine status
        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (
            businessDetails.pendingSellerInfoReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            status = 'PENDING_REVIEW';
        } else if (
            businessDetails.pendingSellerInfoReviewStatus ===
            FieldReviewStatus.REJECTED
        ) {
            status = 'REJECTED';
        }

        // Build review info if there's a pending change
        let reviewInfo: SellerInfoReviewInfo | undefined;
        let hoursRemaining = 0;
        if (businessDetails.pendingSellerInfoReviewStatus) {
            reviewInfo = {
                status: businessDetails.pendingSellerInfoReviewStatus,
                submittedAt: businessDetails.pendingSellerInfoSubmittedAt!,
                pendingFullName: businessDetails.pendingSellerFullName,
                pendingIdType: businessDetails.pendingSellerIdType,
                pendingNicNumber: businessDetails.pendingSellerNicNumber,
                pendingPassportNumber: businessDetails.pendingSellerPassportNumber,
                pendingNicFrontUrl: businessDetails.pendingSellerNicFrontUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerNicFrontUrl)
                    : null,
                pendingNicBackUrl: businessDetails.pendingSellerNicBackUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerNicBackUrl)
                    : null,
                pendingPassportUrl: businessDetails.pendingSellerPassportUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerPassportUrl)
                    : null,
                originalFullName: businessDetails.sellerFullName,
                originalIdType: businessDetails.sellerIdType,
                originalNicNumber: businessDetails.sellerNicNumber,
                originalPassportNumber: businessDetails.sellerPassportNumber,
            };

            if (
                businessDetails.pendingSellerInfoReviewStatus ===
                FieldReviewStatus.REJECTED
            ) {
                hoursRemaining = businessDetails.pendingSellerInfoAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (businessDetails.pendingSellerInfoAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                reviewInfo.rejectedAt = businessDetails.pendingSellerInfoReviewedAt;
                reviewInfo.reasons = businessDetails.pendingSellerInfoReviewReasons;
                reviewInfo.customReason =
                    businessDetails.pendingSellerInfoCustomReason;
                reviewInfo.autoRevertAt =
                    businessDetails.pendingSellerInfoAutoRevertAt;
                reviewInfo.hoursRemaining = hoursRemaining;
                reviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status
        let canUpdateSellerInfo: boolean;
        if (status === 'PENDING_REVIEW') {
            canUpdateSellerInfo = false; // Cannot update while pending review
        } else if (status === 'REJECTED') {
            canUpdateSellerInfo = hoursRemaining > 0; // Can resubmit within 48h window
        } else {
            canUpdateSellerInfo = canUpdateByTime; // ACTIVE: check 24h cooldown
        }

        return {
            id: businessDetails.id,
            partnerId: businessDetails.seller.partnerId,
            storeId: businessDetails.seller.store.storeId,
            sellerFullName: businessDetails.sellerFullName,
            sellerIdType: businessDetails.sellerIdType,
            sellerNicNumber: businessDetails.sellerNicNumber,
            sellerPassportNumber: businessDetails.sellerPassportNumber,
            sellerNicFrontUrl: businessDetails.sellerNicFrontUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerNicFrontUrl)
                : null,
            sellerNicBackUrl: businessDetails.sellerNicBackUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerNicBackUrl)
                : null,
            sellerPassportUrl: businessDetails.sellerPassportUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerPassportUrl)
                : null,
            sellerWhatsappNumber: businessDetails.sellerWhatsappNumber,
            sellerWhatsappVerified: businessDetails.sellerWhatsappVerified,
            sellerInfoStatus: status,
            sellerInfoLastUpdatedAt: businessDetails.sellerInfoLastUpdatedAt,
            sellerInfoCanUpdateAfter: businessDetails.sellerInfoCanUpdateAfter,
            canUpdateSellerInfo,
            sellerInfoReviewInfo: reviewInfo,
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
        };
    }
}
