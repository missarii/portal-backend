import {
    Injectable,
    BadRequestException,
    ForbiddenException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { UpdatePicDto } from '../dto/update-pic.dto';
import { PicResponseDto, PicReviewInfo } from '../dto/pic-response.dto';
import { BusinessType, FieldReviewStatus, IdType } from '@prisma/client';

@Injectable()
export class PicService {
    private readonly logger = new Logger(PicService.name);
    private readonly UPDATE_RESTRICTION_HOURS = 24;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
    ) {}

    async getPic(sellerId: string): Promise<PicResponseDto> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            include: {
                seller: {
                    select: {
                        partnerId: true,
                        store: { select: { storeId: true } },
                    },
                },
            },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        if (businessDetails.businessType !== BusinessType.COMPANY) {
            throw new ForbiddenException('This endpoint is only for COMPANY business type');
        }

        return await this.mapToPicResponse(businessDetails);
    }

    async updatePic(
        sellerId: string,
        dto: UpdatePicDto,
        files?: {
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        },
    ): Promise<{ success: boolean; message: string; data: PicResponseDto }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        if (businessDetails.businessType !== BusinessType.COMPANY) {
            throw new ForbiddenException('PIC can only be updated for COMPANY business type');
        }

        if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.PENDING) {
            throw new BadRequestException(
                'You already have a pending PIC change awaiting admin review',
            );
        }

        // Check 24-hour restriction
        if (
            businessDetails.picLastUpdatedAt &&
            businessDetails.pendingPicReviewStatus !== FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter = businessDetails.picCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `PIC can only be updated once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can update again in ${hoursRemaining} hours.`,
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

        if (dto.picIdType === IdType.NIC) {
            // Keep existing pending NIC docs if no new file uploaded; passport cleared
            nicFrontUrl = businessDetails.pendingPicNicFrontUrl ?? null;
            nicBackUrl = businessDetails.pendingPicNicBackUrl ?? null;
            if (files?.picNicFront?.[0]) {
                nicFrontUrl = await this.s3Service.uploadPicNicFront(
                    files.picNicFront[0],
                    seller!.partnerId,
                );
            }
            if (files?.picNicBack?.[0]) {
                nicBackUrl = await this.s3Service.uploadPicNicBack(
                    files.picNicBack[0],
                    seller!.partnerId,
                );
            }
        } else if (dto.picIdType === IdType.PASSPORT) {
            // Keep existing pending passport doc if no new file uploaded; NIC docs cleared
            passportUrl = businessDetails.pendingPicPassportUrl ?? null;
            if (files?.picPassport?.[0]) {
                passportUrl = await this.s3Service.uploadPicPassport(
                    files.picPassport[0],
                    seller!.partnerId,
                );
            }
        }

        const updated = await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                pendingPicFullName: dto.picFullName,
                pendingPicIdType: dto.picIdType,
                pendingPicNicNumber: dto.picIdType === IdType.NIC ? dto.picNicNumber : null,
                pendingPicPassportNumber:
                    dto.picIdType === IdType.PASSPORT ? dto.picPassportNumber : null,
                pendingPicNicFrontUrl: nicFrontUrl,
                pendingPicNicBackUrl: nicBackUrl,
                pendingPicPassportUrl: passportUrl,
                pendingPicSubmittedAt: new Date(),
                pendingPicReviewStatus: FieldReviewStatus.PENDING,
                pendingPicReviewReasons: [],
                pendingPicCustomReason: null,
                pendingPicReviewedAt: null,
                pendingPicReviewedBy: null,
                pendingPicAutoRevertAt: null,
            },
            include: {
                seller: {
                    select: {
                        partnerId: true,
                        store: { select: { storeId: true } },
                    },
                },
            },
        });

        this.logger.log(`PIC update submitted for review: ${updated.seller.partnerId}`);

        return {
            success: true,
            message: 'Person in charge change submitted for admin review',
            data: await this.mapToPicResponse(updated),
        };
    }

    private async mapToPicResponse(businessDetails: any): Promise<PicResponseDto> {
        const now = new Date();
        const canUpdateAfter = businessDetails.picCanUpdateAfter;
        const canUpdateByTime = !canUpdateAfter || now >= canUpdateAfter;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.PENDING) {
            status = 'PENDING_REVIEW';
        } else if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.REJECTED) {
            status = 'REJECTED';
        }

        let reviewInfo: PicReviewInfo | undefined;
        let hoursRemaining = 0;
        if (businessDetails.pendingPicReviewStatus) {
            reviewInfo = {
                status: businessDetails.pendingPicReviewStatus,
                submittedAt: businessDetails.pendingPicSubmittedAt!,
                pendingPicFullName: businessDetails.pendingPicFullName,
                pendingPicIdType: businessDetails.pendingPicIdType,
                pendingPicNicNumber: businessDetails.pendingPicNicNumber,
                pendingPicPassportNumber: businessDetails.pendingPicPassportNumber,
                pendingPicNicFrontUrl: businessDetails.pendingPicNicFrontUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicNicFrontUrl)
                    : null,
                pendingPicNicBackUrl: businessDetails.pendingPicNicBackUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicNicBackUrl)
                    : null,
                pendingPicPassportUrl: businessDetails.pendingPicPassportUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicPassportUrl)
                    : null,
                originalPicFullName: businessDetails.picFullName,
                originalPicIdType: businessDetails.picIdType,
                originalPicNicNumber: businessDetails.picNicNumber,
                originalPicPassportNumber: businessDetails.picPassportNumber,
            };

            if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.REJECTED) {
                hoursRemaining = businessDetails.pendingPicAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (businessDetails.pendingPicAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                reviewInfo.rejectedAt = businessDetails.pendingPicReviewedAt;
                reviewInfo.reasons = businessDetails.pendingPicReviewReasons;
                reviewInfo.customReason = businessDetails.pendingPicCustomReason;
                reviewInfo.autoRevertAt = businessDetails.pendingPicAutoRevertAt;
                reviewInfo.hoursRemaining = hoursRemaining;
                reviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status
        let canUpdatePic: boolean;
        if (status === 'PENDING_REVIEW') {
            canUpdatePic = false; // Cannot update while pending review
        } else if (status === 'REJECTED') {
            canUpdatePic = hoursRemaining > 0; // Can resubmit within 48h window
        } else {
            canUpdatePic = canUpdateByTime; // ACTIVE: check 24h cooldown
        }

        return {
            id: businessDetails.id,
            partnerId: businessDetails.seller.partnerId,
            storeId: businessDetails.seller.store.storeId,
            picFullName: businessDetails.picFullName,
            picIdType: businessDetails.picIdType,
            picNicNumber: businessDetails.picNicNumber,
            picPassportNumber: businessDetails.picPassportNumber,
            picNicFrontUrl: businessDetails.picNicFrontUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picNicFrontUrl)
                : null,
            picNicBackUrl: businessDetails.picNicBackUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picNicBackUrl)
                : null,
            picPassportUrl: businessDetails.picPassportUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picPassportUrl)
                : null,
            picStatus: status,
            picLastUpdatedAt: businessDetails.picLastUpdatedAt,
            picCanUpdateAfter: businessDetails.picCanUpdateAfter,
            canUpdatePic,
            picReviewInfo: reviewInfo,
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
        };
    }
}
