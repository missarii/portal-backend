import {
    Injectable,
    BadRequestException,
    ConflictException,
    NotFoundException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { SellerOtpService } from '../../../../../partners-auth/ecommerce/services/seller-otp.service';
import { SellerEmailService } from '../../../../../partners-auth/ecommerce/services/seller-email.service';
import { ChangeBusinessTypeDto } from '../dto/change-business-type.dto';
import {
    BusinessTypeResponseDto,
    BusinessTypeReviewInfo,
} from '../dto/business-type-response.dto';
import { BusinessType, FieldReviewStatus, IdType, SellerOtpPurpose } from '@prisma/client';

@Injectable()
export class BusinessTypeService {
    private readonly logger = new Logger(BusinessTypeService.name);
    private readonly UPDATE_RESTRICTION_HOURS = 24;
    private readonly AUTH_WINDOW_MINUTES = 30;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
        private sellerOtpService: SellerOtpService,
        private sellerEmailService: SellerEmailService,
    ) {}

    async getBusinessType(sellerId: string): Promise<BusinessTypeResponseDto> {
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

        return this.mapToBusinessTypeResponse(businessDetails);
    }

    // ==================== STEP 1: IDENTITY VERIFICATION (mobile or email OTP) ====================

    /**
     * Step 1a: Send mobile OTP to verify identity before business type change
     */
    async sendMobileOtp(
        sellerId: string,
    ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        await this.checkPreConditions(sellerId);

        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { mobile: true, mobileVerified: true },
        });

        if (!seller) throw new NotFoundException('Seller account not found');
        if (!seller.mobileVerified) {
            throw new BadRequestException('Your mobile number must be verified first');
        }

        const result = await this.sellerOtpService.createMobileOtp(
            seller.mobile,
            'BUSINESS_TYPE_CHANGE',
        );

        return {
            expiresAt: result.expiresAt,
            alreadySent: result.alreadySent,
            remainingSeconds: result.remainingSeconds,
        };
    }

    /**
     * Step 1b: Verify mobile OTP → grants authorization window
     */
    async verifyMobileOtp(
        sellerId: string,
        code: string,
    ): Promise<{ expiresAt: Date }> {
        return this.verifyIdentityOtp(sellerId, code, 'mobile');
    }

    /**
     * Step 1a (alt): Send email OTP to verify identity before business type change
     */
    async sendEmailOtp(
        sellerId: string,
    ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        await this.checkPreConditions(sellerId);

        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { email: true, emailVerified: true },
        });

        if (!seller) throw new NotFoundException('Seller account not found');
        if (!seller.emailVerified) {
            throw new BadRequestException('Your email must be verified first');
        }

        const result = await this.sellerEmailService.sendAccountChangeEmailOtp(
            sellerId,
            'BUSINESS_TYPE_CHANGE',
        );

        return {
            expiresAt: result.expiresAt,
            alreadySent: result.alreadySent,
            remainingSeconds: result.remainingSeconds,
        };
    }

    /**
     * Step 1b (alt): Verify email OTP → grants authorization window
     */
    async verifyEmailOtp(
        sellerId: string,
        code: string,
    ): Promise<{ expiresAt: Date }> {
        return this.verifyIdentityOtp(sellerId, code, 'email');
    }

    // ==================== STEP 2: WHATSAPP VERIFICATION ====================

    /**
     * Step 2a: Request OTP to new business WhatsApp number
     * Must be called within the authorization window from step 1
     */
    async requestWhatsappOtp(
        sellerId: string,
        whatsappNumber: string,
    ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            select: { businessTypeChangeAuthExpiresAt: true },
        });

        if (!businessDetails) throw new NotFoundException('Business details not found');

        if (
            !businessDetails.businessTypeChangeAuthExpiresAt ||
            new Date() > businessDetails.businessTypeChangeAuthExpiresAt
        ) {
            throw new BadRequestException(
                'The process timed out. Please try again.',
            );
        }

        await this.validateWhatsappUniqueness(whatsappNumber, sellerId);

        const result = await this.sellerOtpService.createMobileOtp(
            whatsappNumber,
            'WHATSAPP_VERIFY',
            sellerId,
        );

        return {
            expiresAt: result.expiresAt,
            alreadySent: result.alreadySent,
            remainingSeconds: result.remainingSeconds,
        };
    }

    /**
     * Step 2b: Verify WhatsApp OTP
     * Marks the OTP record as verified in the SellerOtp table
     */
    async verifyWhatsappOtp(
        sellerId: string,
        whatsappNumber: string,
        code: string,
    ): Promise<{ whatsappNumber: string }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            select: { businessTypeChangeAuthExpiresAt: true },
        });

        if (!businessDetails) throw new NotFoundException('Business details not found');

        if (
            !businessDetails.businessTypeChangeAuthExpiresAt ||
            new Date() > businessDetails.businessTypeChangeAuthExpiresAt
        ) {
            throw new BadRequestException(
                'The process timed out. Please try again.',
            );
        }

        // Re-validate uniqueness before confirming
        await this.validateWhatsappUniqueness(whatsappNumber, sellerId);

        // Verify OTP — leaves a verified=true record in SellerOtp table
        // (checked at submit time, same as registration flow)
        await this.sellerOtpService.verifyMobileOtp(whatsappNumber, code, 'WHATSAPP_VERIFY');

        this.logger.log(`Seller ${sellerId} verified business type change WhatsApp: ${whatsappNumber}`);

        return { whatsappNumber };
    }

    // ==================== STEP 3: SUBMIT BUSINESS TYPE CHANGE ====================

    async changeBusinessType(
        sellerId: string,
        dto: ChangeBusinessTypeDto,
        files?: {
            businessRegistrationCert?: Express.Multer.File[];
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        },
    ): Promise<{
        success: boolean;
        message: string;
        data: BusinessTypeResponseDto;
    }> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (!businessDetails) {
            throw new BadRequestException('Business details not found');
        }

        // CRITICAL: Only LOCAL_SELLER can change to COMPANY (not vice versa)
        // Exception: allow resubmission when businessType is temporarily COMPANY due to a rejected pending change
        if (
            businessDetails.businessType === BusinessType.COMPANY &&
            businessDetails.pendingBusinessTypeReviewStatus !== FieldReviewStatus.REJECTED
        ) {
            throw new BadRequestException(
                'Business type change from COMPANY to LOCAL_SELLER is not allowed',
            );
        }

        if (dto.businessType === BusinessType.LOCAL_SELLER) {
            throw new BadRequestException(
                'You are already a LOCAL_SELLER. Only LOCAL_SELLER → COMPANY transition is allowed.',
            );
        }

        // Check if there's already a pending change
        if (
            businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING
        ) {
            throw new BadRequestException(
                'You already have a pending business type change awaiting admin review',
            );
        }

        // Check 24-hour restriction
        if (
            businessDetails.businessTypeLastUpdatedAt &&
            businessDetails.pendingBusinessTypeReviewStatus !== FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter = businessDetails.businessTypeCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `Business type can only be changed once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can change again in ${hoursRemaining} hours.`,
                );
            }
        }

        // Verify identity authorization window is still valid
        if (
            !businessDetails.businessTypeChangeAuthExpiresAt ||
            new Date() > businessDetails.businessTypeChangeAuthExpiresAt
        ) {
            throw new BadRequestException(
                'The process timed out. Please try again.',
            );
        }

        // Verify WhatsApp has been OTP-verified (check SellerOtp table — same pattern as registration)
        const isWhatsappVerified = await this.isWhatsappOtpVerified(
            dto.businessWhatsappNumber!,
            sellerId,
        );
        if (!isWhatsappVerified) {
            throw new BadRequestException(
                'Business WhatsApp number must be verified before submitting. Please complete the WhatsApp OTP step.',
            );
        }

        // Get partnerId for S3 uploads
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { partnerId: true },
        });

        // Upload files to S3
        let certUrl: string | undefined;
        let picNicFrontUrl: string | undefined;
        let picNicBackUrl: string | undefined;
        let picPassportUrl: string | undefined;

        if (files?.businessRegistrationCert?.[0]) {
            certUrl = await this.s3Service.uploadBusinessCertificate(
                files.businessRegistrationCert[0],
                seller!.partnerId,
            );
        }

        if (dto.picIdType === IdType.NIC) {
            if (files?.picNicFront?.[0]) {
                picNicFrontUrl = await this.s3Service.uploadPicNicFront(
                    files.picNicFront[0],
                    seller!.partnerId,
                );
            }
            if (files?.picNicBack?.[0]) {
                picNicBackUrl = await this.s3Service.uploadPicNicBack(
                    files.picNicBack[0],
                    seller!.partnerId,
                );
            }
        } else if (dto.picIdType === IdType.PASSPORT) {
            if (files?.picPassport?.[0]) {
                picPassportUrl = await this.s3Service.uploadPicPassport(
                    files.picPassport[0],
                    seller!.partnerId,
                );
            }
        }

        const pendingWhatsapp = businessDetails.pendingBusinessTypeWhatsappNumber;

        // Create pending change with ALL company details, PIC info, and WhatsApp
        const updated = await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                // Apply business type immediately (optimistic — reverted if rejected)
                businessType: dto.businessType,

                // Track the pending change for admin review
                pendingBusinessType: dto.businessType,
                pendingBusinessTypeSubmittedAt: new Date(),
                pendingBusinessTypeReviewStatus: FieldReviewStatus.PENDING,
                pendingBusinessTypeReviewReasons: [],
                pendingBusinessTypeCustomReason: null,
                pendingBusinessTypeReviewedAt: null,
                pendingBusinessTypeReviewedBy: null,
                pendingBusinessTypeAutoRevertAt: null,

                // Company info (stored in pending fields)
                pendingLegalName: dto.legalName,
                pendingLegalForm: dto.legalForm,
                pendingBusinessRegistrationNumber: dto.businessRegistrationNumber,
                pendingBusinessRegistrationCertUrl: certUrl,
                pendingCompanyInfoSubmittedAt: new Date(),
                pendingCompanyInfoReviewStatus: FieldReviewStatus.PENDING,

                // PIC info (stored in pending fields)
                pendingPicFullName: dto.picFullName,
                pendingPicIdType: dto.picIdType,
                pendingPicNicNumber:
                    dto.picIdType === IdType.NIC ? dto.picNicNumber : null,
                pendingPicPassportNumber:
                    dto.picIdType === IdType.PASSPORT ? dto.picPassportNumber : null,
                pendingPicNicFrontUrl: picNicFrontUrl,
                pendingPicNicBackUrl: picNicBackUrl,
                pendingPicPassportUrl: picPassportUrl,
                pendingPicSubmittedAt: new Date(),
                pendingPicReviewStatus: FieldReviewStatus.PENDING,

                // Store the verified WhatsApp — applied to businessWhatsappNumber on admin approval
                pendingBusinessTypeWhatsappNumber: dto.businessWhatsappNumber,

                // Clear authorization window — it has been consumed
                businessTypeChangeAuthExpiresAt: null,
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

        this.logger.log(
            `Business type change with company details submitted for review: ${updated.seller.partnerId} (${BusinessType.LOCAL_SELLER} → ${dto.businessType}), WhatsApp: ${pendingWhatsapp}`,
        );

        return {
            success: true,
            message: 'Business type change submitted for admin review',
            data: this.mapToBusinessTypeResponse(updated),
        };
    }

    // ==================== PRIVATE HELPERS ====================

    /**
     * Check preconditions before sending any OTP — fail fast before issuing an OTP
     */
    private async checkPreConditions(sellerId: string): Promise<void> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            select: {
                businessType: true,
                pendingBusinessTypeReviewStatus: true,
                businessTypeLastUpdatedAt: true,
                businessTypeCanUpdateAfter: true,
            },
        });

        if (!businessDetails) throw new BadRequestException('Business details not found');

        if (
            businessDetails.businessType === BusinessType.COMPANY &&
            businessDetails.pendingBusinessTypeReviewStatus !== FieldReviewStatus.REJECTED
        ) {
            throw new BadRequestException(
                'Business type change from COMPANY to LOCAL_SELLER is not allowed',
            );
        }

        if (businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING) {
            throw new BadRequestException(
                'You already have a pending business type change awaiting admin review',
            );
        }

        if (
            businessDetails.businessTypeLastUpdatedAt &&
            businessDetails.pendingBusinessTypeReviewStatus !== FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter = businessDetails.businessTypeCanUpdateAfter || now;
            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `Business type can only be changed once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can change again in ${hoursRemaining} hours.`,
                );
            }
        }
    }

    /**
     * Verify mobile or email OTP and grant the authorization window
     */
    private async verifyIdentityOtp(
        sellerId: string,
        code: string,
        type: 'mobile' | 'email',
    ): Promise<{ expiresAt: Date }> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { mobile: true, email: true },
        });

        if (!seller) throw new NotFoundException('Seller account not found');

        if (type === 'mobile') {
            await this.sellerOtpService.verifyMobileOtp(
                seller.mobile,
                code,
                'BUSINESS_TYPE_CHANGE',
            );
        } else {
            await this.sellerEmailService.verifyAccountChangeEmailOtp(
                sellerId,
                code,
                'BUSINESS_TYPE_CHANGE',
            );
        }

        const authorizationExpiresAt = new Date(
            Date.now() + this.AUTH_WINDOW_MINUTES * 60 * 1000,
        );

        await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                businessTypeChangeAuthExpiresAt: authorizationExpiresAt,
            },
        });

        await this.sellerOtpService.cleanupOtps(seller.mobile, 'BUSINESS_TYPE_CHANGE');
        await this.sellerEmailService.cleanupOtps(seller.email, 'BUSINESS_TYPE_CHANGE');

        this.logger.log(
            `Seller ${sellerId} identity verified (${type}) for business type change. Auth window: ${authorizationExpiresAt.toISOString()}`,
        );

        return { expiresAt: authorizationExpiresAt };
    }

    /**
     * Check if a WhatsApp number has a verified OTP record for this seller
     * Mirrors the registration flow (SellerWhatsappVerificationService.isWhatsappVerified)
     */
    private async isWhatsappOtpVerified(
        whatsappNumber: string,
        sellerId: string,
    ): Promise<boolean> {
        const verified = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: whatsappNumber,
                verified: true,
                purpose: SellerOtpPurpose.WHATSAPP_VERIFY,
                sellerId,
            },
        });
        return !!verified;
    }

    /**
     * Validate that a WhatsApp number is globally unique across sellers and buyers
     */
    private async validateWhatsappUniqueness(
        whatsappNumber: string,
        sellerId: string,
    ): Promise<void> {
        const [existingSellerWhatsapp, existingCompanyWhatsapp, existingBuyer] = await Promise.all([
            this.prisma.businessDetails.findFirst({
                where: { sellerWhatsappNumber: whatsappNumber, sellerId: { not: sellerId } },
            }),
            this.prisma.businessDetails.findFirst({
                where: {
                    businessWhatsappNumber: whatsappNumber,
                    sellerId: { not: sellerId },
                },
            }),
            this.prisma.user.findFirst({
                where: { whatsappNumber: whatsappNumber },
            }),
        ]);

        if (existingSellerWhatsapp || existingCompanyWhatsapp || existingBuyer) {
            throw new ConflictException('Unable to register this number');
        }
    }

    private mapToBusinessTypeResponse(
        businessDetails: any,
    ): BusinessTypeResponseDto {
        const now = new Date();
        const canUpdateAfter = businessDetails.businessTypeCanUpdateAfter;
        const canUpdateByTime = !canUpdateAfter || now >= canUpdateAfter;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (
            businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING
        ) {
            status = 'PENDING_REVIEW';
        } else if (
            businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED
        ) {
            status = 'REJECTED';
        }

        let reviewInfo: BusinessTypeReviewInfo | undefined;
        let hoursRemaining = 0;
        if (businessDetails.pendingBusinessTypeReviewStatus) {
            reviewInfo = {
                status: businessDetails.pendingBusinessTypeReviewStatus,
                submittedAt: businessDetails.pendingBusinessTypeSubmittedAt!,
                pendingBusinessType: businessDetails.pendingBusinessType,
                currentBusinessType: businessDetails.businessType,
                // Always surface the pending WhatsApp during PENDING and REJECTED windows
                pendingWhatsappNumber: businessDetails.pendingBusinessTypeWhatsappNumber ?? null,
            };

            if (
                businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED
            ) {
                hoursRemaining = businessDetails.pendingBusinessTypeAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (businessDetails.pendingBusinessTypeAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                reviewInfo.rejectedAt = businessDetails.pendingBusinessTypeReviewedAt;
                reviewInfo.reasons = businessDetails.pendingBusinessTypeReviewReasons;
                reviewInfo.customReason = businessDetails.pendingBusinessTypeCustomReason;
                reviewInfo.autoRevertAt = businessDetails.pendingBusinessTypeAutoRevertAt;
                reviewInfo.hoursRemaining = hoursRemaining;
                reviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status and business type
        // CRITICAL: COMPANY business type is immutable (one-way LOCAL_SELLER → COMPANY only)
        let canUpdateBusinessType: boolean;
        if (status === 'PENDING_REVIEW') {
            canUpdateBusinessType = false; // Cannot update while pending review
        } else if (status === 'REJECTED') {
            canUpdateBusinessType = hoursRemaining > 0; // Can resubmit within 48h window
        } else if (businessDetails.businessType === BusinessType.COMPANY) {
            canUpdateBusinessType = false; // COMPANY type is immutable
        } else {
            canUpdateBusinessType = canUpdateByTime; // LOCAL_SELLER: check 24h cooldown
        }

        return {
            id: businessDetails.id,
            partnerId: businessDetails.seller.partnerId,
            storeId: businessDetails.seller.store.storeId,
            businessType: businessDetails.businessType,
            businessTypeStatus: status,
            businessTypeLastUpdatedAt: businessDetails.businessTypeLastUpdatedAt,
            businessTypeCanUpdateAfter: businessDetails.businessTypeCanUpdateAfter,
            canUpdateBusinessType,
            businessTypeReviewInfo: reviewInfo,
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
        };
    }
}
