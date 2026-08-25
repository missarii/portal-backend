import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { UpdateCompanyInfoDto } from '../dto/update-company-info.dto';
import {
    CompanyInfoResponseDto,
    CompanyInfoReviewInfo,
} from '../dto/company-info-response.dto';
import { BusinessType, FieldReviewStatus } from '@prisma/client';

@Injectable()
export class CompanyInfoService {
    private readonly logger = new Logger(CompanyInfoService.name);
    private readonly UPDATE_RESTRICTION_HOURS = 24;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
    ) {}

    /**
     * Get current company info with pending status
     */
    async getCompanyInfo(sellerId: string): Promise<CompanyInfoResponseDto> {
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

        // Only COMPANY can use this endpoint
        if (businessDetails.businessType !== BusinessType.COMPANY) {
            throw new ForbiddenException(
                'This endpoint is only for COMPANY business type',
            );
        }

        return await this.mapToCompanyInfoResponse(businessDetails);
    }

    /**
     * Submit company info update for admin review
     */
    async updateCompanyInfo(
        sellerId: string,
        dto: UpdateCompanyInfoDto,
        file?: Express.Multer.File,
    ): Promise<{
        success: boolean;
        message: string;
        data: CompanyInfoResponseDto;
    }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        // Only COMPANY can update company info
        if (businessDetails.businessType !== BusinessType.COMPANY) {
            throw new ForbiddenException(
                'Company info can only be updated for COMPANY business type',
            );
        }

        // Check if there's already a pending change
        if (
            businessDetails.pendingCompanyInfoReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            throw new BadRequestException(
                'You already have a pending company info change awaiting admin review',
            );
        }

        // Check 24-hour restriction (only if not first update and not resubmitting after rejection)
        if (
            businessDetails.companyInfoLastUpdatedAt &&
            businessDetails.pendingCompanyInfoReviewStatus !==
                FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter =
                businessDetails.companyInfoCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `Company info can only be updated once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can update again in ${hoursRemaining} hours.`,
                );
            }
        }

        // Upload certificate to S3 if provided
        let certUrl = businessDetails.pendingBusinessRegistrationCertUrl;
        if (file) {
            const seller = await this.prisma.sellerAccount.findUnique({
                where: { id: sellerId },
                select: { partnerId: true },
            });
            certUrl = await this.s3Service.uploadBusinessCertificate(file, seller!.partnerId);
        }

        // Create pending change
        const updated = await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                pendingLegalName: dto.legalName,
                pendingLegalForm: dto.legalForm,
                pendingBusinessRegistrationNumber: dto.businessRegistrationNumber,
                pendingBusinessRegistrationCertUrl: certUrl,
                pendingCompanyInfoSubmittedAt: new Date(),
                pendingCompanyInfoReviewStatus: FieldReviewStatus.PENDING,
                // Clear rejection info if resubmitting
                pendingCompanyInfoReviewReasons: [],
                pendingCompanyInfoCustomReason: null,
                pendingCompanyInfoReviewedAt: null,
                pendingCompanyInfoReviewedBy: null,
                pendingCompanyInfoAutoRevertAt: null,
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
            `Company info update submitted for review: ${updated.seller.partnerId}`,
        );

        return {
            success: true,
            message: 'Company info change submitted for admin review',
            data: await this.mapToCompanyInfoResponse(updated),
        };
    }

    /**
     * Map BusinessDetails to CompanyInfoResponseDto
     */
    private async mapToCompanyInfoResponse(
        businessDetails: any,
    ): Promise<CompanyInfoResponseDto> {
        const now = new Date();
        const canUpdateAfter = businessDetails.companyInfoCanUpdateAfter;
        const canUpdateByTime = !canUpdateAfter || now >= canUpdateAfter;

        // Determine status
        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (
            businessDetails.pendingCompanyInfoReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            status = 'PENDING_REVIEW';
        } else if (
            businessDetails.pendingCompanyInfoReviewStatus ===
            FieldReviewStatus.REJECTED
        ) {
            status = 'REJECTED';
        }

        // Build review info if there's a pending change
        let reviewInfo: CompanyInfoReviewInfo | undefined;
        let hoursRemaining = 0;
        if (businessDetails.pendingCompanyInfoReviewStatus) {
            reviewInfo = {
                status: businessDetails.pendingCompanyInfoReviewStatus,
                submittedAt: businessDetails.pendingCompanyInfoSubmittedAt!,
                pendingLegalName: businessDetails.pendingLegalName,
                pendingLegalForm: businessDetails.pendingLegalForm,
                pendingBusinessRegistrationNumber:
                    businessDetails.pendingBusinessRegistrationNumber,
                pendingBusinessRegistrationCertUrl: businessDetails.pendingBusinessRegistrationCertUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingBusinessRegistrationCertUrl)
                    : null,
                originalLegalName: businessDetails.legalName,
                originalLegalForm: businessDetails.legalForm,
                originalBusinessRegistrationNumber:
                    businessDetails.businessRegistrationNumber,
                originalBusinessRegistrationCertUrl: businessDetails.businessRegistrationCertUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.businessRegistrationCertUrl)
                    : null,
            };

            if (
                businessDetails.pendingCompanyInfoReviewStatus ===
                FieldReviewStatus.REJECTED
            ) {
                hoursRemaining = businessDetails.pendingCompanyInfoAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (businessDetails.pendingCompanyInfoAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                reviewInfo.rejectedAt =
                    businessDetails.pendingCompanyInfoReviewedAt;
                reviewInfo.reasons = businessDetails.pendingCompanyInfoReviewReasons;
                reviewInfo.customReason =
                    businessDetails.pendingCompanyInfoCustomReason;
                reviewInfo.autoRevertAt =
                    businessDetails.pendingCompanyInfoAutoRevertAt;
                reviewInfo.hoursRemaining = hoursRemaining;
                reviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status
        let canUpdateCompanyInfo: boolean;
        if (status === 'PENDING_REVIEW') {
            canUpdateCompanyInfo = false; // Cannot update while pending review
        } else if (status === 'REJECTED') {
            canUpdateCompanyInfo = hoursRemaining > 0; // Can resubmit within 48h window
        } else {
            canUpdateCompanyInfo = canUpdateByTime; // ACTIVE: check 24h cooldown
        }

        return {
            id: businessDetails.id,
            partnerId: businessDetails.seller.partnerId,
            storeId: businessDetails.seller.store.storeId,
            legalName: businessDetails.legalName,
            legalForm: businessDetails.legalForm,
            businessRegistrationNumber: businessDetails.businessRegistrationNumber,
            businessRegistrationCertUrl: businessDetails.businessRegistrationCertUrl
                ? await this.s3Service.getSignedUrl(businessDetails.businessRegistrationCertUrl)
                : null,
            companyInfoStatus: status,
            companyInfoLastUpdatedAt: businessDetails.companyInfoLastUpdatedAt,
            companyInfoCanUpdateAfter: businessDetails.companyInfoCanUpdateAfter,
            canUpdateCompanyInfo,
            companyInfoReviewInfo: reviewInfo,
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
        };
    }
}
