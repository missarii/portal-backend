import {
    Injectable,
    Logger,
    BadRequestException,
    NotFoundException,
    ConflictException,
    Inject,
    forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { S3Service } from '../../../../common/services/s3.service';
import { SellerWhatsappVerificationService } from './seller-whatsapp-verification.service';
import { BankDetailsService } from '../../bank-details/services/bank-details.service';
import { SellerManagementService } from '../../../../admin/seller-management/services/seller-management.service';
import { SubmitBusinessDetailsDto } from '../dto/submit-business-details.dto';
import { BusinessDetailsResponseDto } from '../dto/business-details-response.dto';
import { BusinessType, IdType, BusinessDetailsStatus } from '@prisma/client';

/**
 * Business Details Service
 * Handles seller business registration (Step 2 of registration)
 * 
 * Business Details Lifecycle:
 * 1. createBusinessDetailsDisabled - Called during seller signup (creates empty record with status DISABLED)
 * 2. initializeBusinessDetails - Called when Store status becomes PENDING (activates: DISABLED -> ACTIVE)
 * 3. submitBusinessDetails - Seller submits business info with documents (status changes to PENDING)
 * 4. Admin approval/rejection - Admin changes status to APPROVED or REJECTED
 */
@Injectable()
export class BusinessDetailsService {
    private readonly logger = new Logger(BusinessDetailsService.name);

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
        private whatsappVerificationService: SellerWhatsappVerificationService,
        @Inject(forwardRef(() => BankDetailsService))
        private bankDetailsService: BankDetailsService,
        private sellerManagementService: SellerManagementService,
    ) { }

    /**
     * Create business details in DISABLED state during seller signup
     * Called automatically after seller account creation
     * Status will be activated when store status becomes PENDING
     */
    async createBusinessDetailsDisabled(
        sellerId: string,
        partnerId: string,
        storeId: string
    ): Promise<BusinessDetailsResponseDto> {
        this.logger.log(`Creating business details (DISABLED) for seller: ${sellerId}`);

        // Check if business details already exist
        const existing = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (existing) {
            this.logger.log(`Business details already exist for seller: ${sellerId}`);
            return this.mapToResponse(existing);
        }

        // Create new business details with DISABLED status
        const businessDetails = await this.prisma.businessDetails.create({
            data: {
                sellerId,
                partnerId,
                storeId,
                status: BusinessDetailsStatus.DISABLED,
                sellerWhatsappVerified: false,
                businessWhatsappVerified: false,
            },
        });

        this.logger.log(`Business details created (DISABLED) for seller: ${sellerId}`);
        return this.mapToResponse(businessDetails);
    }

    /**
     * Activate business details when store becomes PENDING
     * Called automatically by Store service when store details are submitted
     */
    async initializeBusinessDetails(
        sellerId: string,
        partnerId: string,
        storeId: string
    ): Promise<BusinessDetailsResponseDto> {
        this.logger.log(`Activating business details for seller: ${sellerId}`);

        // Check if business details already exist
        const existing = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (existing) {
            // If exists but DISABLED, activate it
            if (existing.status === BusinessDetailsStatus.DISABLED) {
                const updated = await this.prisma.businessDetails.update({
                    where: { sellerId },
                    data: { status: BusinessDetailsStatus.ACTIVE },
                });
                this.logger.log(`Business details activated for seller: ${sellerId}`);
                return this.mapToResponse(updated);
            }

            this.logger.log(`Business details already active for seller: ${sellerId}`);
            return this.mapToResponse(existing);
        }

        // Fallback: Create if doesn't exist (shouldn't happen in normal flow)
        this.logger.warn(`Business details not found for seller ${sellerId}, creating now...`);
        const businessDetails = await this.prisma.businessDetails.create({
            data: {
                sellerId,
                partnerId,
                storeId,
                status: BusinessDetailsStatus.ACTIVE,
                sellerWhatsappVerified: false,
                businessWhatsappVerified: false,
            },
        });

        this.logger.log(`Business details created and activated for seller: ${sellerId}`);
        return this.mapToResponse(businessDetails);
    }

    /**
     * Get business details for authenticated seller
     */
    async getBusinessDetails(sellerId: string): Promise<BusinessDetailsResponseDto | null> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
        });

        if (!businessDetails) {
            return null;
        }

        return this.mapToResponse(businessDetails);
    }

    /**
     * Submit business details with validation and file uploads
     */
    async submitBusinessDetails(
        sellerId: string,
        dto: SubmitBusinessDetailsDto,
        files: {
            sellerNicFront?: Express.Multer.File[];
            sellerNicBack?: Express.Multer.File[];
            sellerPassport?: Express.Multer.File[];
            businessRegistrationCert?: Express.Multer.File[];
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        }
    ): Promise<BusinessDetailsResponseDto> {
        this.logger.log(`Submitting business details for seller: ${sellerId}`);

        // 1. Get seller and business details
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { businessDetails: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller account not found');
        }

        if (!seller.businessDetails) {
            throw new BadRequestException('Business details not initialized. Please complete store details first.');
        }

        // Check if status allows submission (ACTIVE for new, REJECTED for resubmission)
        const currentStatus = seller.businessDetails.status;
        if (currentStatus !== BusinessDetailsStatus.ACTIVE && currentStatus !== BusinessDetailsStatus.REJECTED) {
            throw new BadRequestException(`Cannot submit business details. Current status: ${seller.businessDetails.status}`);
        }

        const isResubmission = currentStatus === BusinessDetailsStatus.REJECTED;

        // 2. Validate based on business type
        await this.validateBusinessDetails(dto, files, sellerId);

        // 3. Upload files to S3 (only files matching the selected ID type)
        const fileUrls = await this.uploadFiles(
            seller.partnerId,
            dto.businessType,
            dto.sellerIdType,
            dto.picIdType,
            files
        );

        // 4. Update business details
        const updatedBusinessDetails = await this.prisma.businessDetails.update({
            where: { sellerId },
            data: {
                businessType: dto.businessType,

                // Local Seller fields
                ...(dto.businessType === BusinessType.LOCAL_SELLER && {
                    sellerFullName: dto.sellerFullName,
                    sellerWhatsappNumber: dto.sellerWhatsappNumber,
                    sellerIdType: dto.sellerIdType,
                    sellerNicNumber: dto.sellerIdType === IdType.NIC ? dto.sellerNicNumber : null,
                    sellerPassportNumber: dto.sellerIdType === IdType.PASSPORT ? dto.sellerPassportNumber : null,
                    sellerNicFrontUrl: fileUrls.sellerNicFront || null,
                    sellerNicBackUrl: fileUrls.sellerNicBack || null,
                    sellerPassportUrl: fileUrls.sellerPassport || null,
                    sellerWhatsappVerified: true, // Already verified before submission
                }),

                // Company fields
                ...(dto.businessType === BusinessType.COMPANY && {
                    legalName: dto.legalName,
                    legalForm: dto.legalForm,
                    businessRegistrationNumber: dto.businessRegistrationNumber,
                    businessRegistrationCertUrl: fileUrls.businessRegistrationCert || null,
                    picFullName: dto.picFullName,
                    businessWhatsappNumber: dto.businessWhatsappNumber,
                    picIdType: dto.picIdType,
                    picNicNumber: dto.picIdType === IdType.NIC ? dto.picNicNumber : null,
                    picPassportNumber: dto.picIdType === IdType.PASSPORT ? dto.picPassportNumber : null,
                    picNicFrontUrl: fileUrls.picNicFront || null,
                    picNicBackUrl: fileUrls.picNicBack || null,
                    picPassportUrl: fileUrls.picPassport || null,
                    businessWhatsappVerified: true, // Already verified before submission
                }),

                // Status and timestamps
                status: isResubmission ? BusinessDetailsStatus.RESUBMITTED : BusinessDetailsStatus.PENDING,
                submittedAt: isResubmission ? seller.businessDetails.submittedAt : new Date(),

                // Clear rejection reasons on resubmission
                ...(isResubmission && {
                    resubmittedAt: new Date(),
                    adminCommands: null,
                    // Reset all LOCAL_SELLER field review statuses
                    sellerFullNameReviewStatus: 'PENDING',
                    sellerFullNameReviewReasons: [],
                    sellerFullNameCustomReason: null,
                    sellerNicNumberReviewStatus: 'PENDING',
                    sellerNicNumberReviewReasons: [],
                    sellerNicNumberCustomReason: null,
                    sellerPassportNumberReviewStatus: 'PENDING',
                    sellerPassportNumberReviewReasons: [],
                    sellerPassportNumberCustomReason: null,
                    sellerNicFrontReviewStatus: 'PENDING',
                    sellerNicFrontReviewReasons: [],
                    sellerNicFrontCustomReason: null,
                    sellerNicBackReviewStatus: 'PENDING',
                    sellerNicBackReviewReasons: [],
                    sellerNicBackCustomReason: null,
                    sellerPassportReviewStatus: 'PENDING',
                    sellerPassportReviewReasons: [],
                    sellerPassportCustomReason: null,
                    // Reset all COMPANY field review statuses
                    legalNameReviewStatus: 'PENDING',
                    legalNameReviewReasons: [],
                    legalNameCustomReason: null,
                    legalFormReviewStatus: 'PENDING',
                    legalFormReviewReasons: [],
                    legalFormCustomReason: null,
                    businessRegNumberReviewStatus: 'PENDING',
                    businessRegNumberReviewReasons: [],
                    businessRegNumberCustomReason: null,
                    businessRegCertReviewStatus: 'PENDING',
                    businessRegCertReviewReasons: [],
                    businessRegCertCustomReason: null,
                    picFullNameReviewStatus: 'PENDING',
                    picFullNameReviewReasons: [],
                    picFullNameCustomReason: null,
                    picNicNumberReviewStatus: 'PENDING',
                    picNicNumberReviewReasons: [],
                    picNicNumberCustomReason: null,
                    picPassportNumberReviewStatus: 'PENDING',
                    picPassportNumberReviewReasons: [],
                    picPassportNumberCustomReason: null,
                    picNicFrontReviewStatus: 'PENDING',
                    picNicFrontReviewReasons: [],
                    picNicFrontCustomReason: null,
                    picNicBackReviewStatus: 'PENDING',
                    picNicBackReviewReasons: [],
                    picNicBackCustomReason: null,
                    picPassportReviewStatus: 'PENDING',
                    picPassportReviewReasons: [],
                    picPassportCustomReason: null,
                }),
            },
        });

        // Activate bank details when business details is submitted (DISABLED -> ACTIVE)
        // Only for initial submission, not resubmission
        if (!isResubmission) {
            await this.bankDetailsService.initializeBankDetails(sellerId);
        }

        this.logger.log(`Business details ${isResubmission ? 're-submitted' : 'submitted'} for seller: ${sellerId}`);

        // Recalculate registration status after submission
        try {
            await this.sellerManagementService.recalculateRegistrationStatus(sellerId);
        } catch (err) {
            this.logger.error(`Failed to recalculate registration status: ${err.message}`);
        }

        return this.mapToResponse(updatedBusinessDetails);
    }

    /**
     * Validate business details based on type
     */
    private async validateBusinessDetails(
        dto: SubmitBusinessDetailsDto,
        files: any,
        sellerId: string
    ): Promise<void> {
        const errors: Record<string, string> = {};

        if (dto.businessType === BusinessType.LOCAL_SELLER) {
            // Validate WhatsApp verification
            const isWhatsappVerified = await this.whatsappVerificationService.isWhatsappVerified(
                dto.sellerWhatsappNumber!,
                sellerId
            );

            if (!isWhatsappVerified) {
                errors.sellerWhatsappNumber = 'WhatsApp number must be verified before submitting';
            }

            // Validate NIC number uniqueness
            if (dto.sellerIdType === IdType.NIC) {
                const existingNic = await this.prisma.businessDetails.findFirst({
                    where: {
                        sellerNicNumber: dto.sellerNicNumber,
                        NOT: { sellerId },
                    },
                });

                if (existingNic) {
                    errors.sellerNicNumber = 'This NIC number is already registered';
                }

                // Validate NIC front and back images
                if (!files.sellerNicFront || files.sellerNicFront.length === 0) {
                    errors.sellerNicFront = 'NIC front side image is required';
                }
                if (!files.sellerNicBack || files.sellerNicBack.length === 0) {
                    errors.sellerNicBack = 'NIC back side image is required';
                }
            }

            // Validate Passport uniqueness and image
            if (dto.sellerIdType === IdType.PASSPORT) {
                const existingPassport = await this.prisma.businessDetails.findFirst({
                    where: {
                        sellerPassportNumber: dto.sellerPassportNumber,
                        NOT: { sellerId },
                    },
                });

                if (existingPassport) {
                    errors.sellerPassportNumber = 'Unable to register this passport number';
                }

                if (!files.sellerPassport || files.sellerPassport.length === 0) {
                    errors.sellerPassport = 'Passport image is required';
                }
            }

        } else if (dto.businessType === BusinessType.COMPANY) {
            // Validate legal name uniqueness
            const existingLegalName = await this.prisma.businessDetails.findFirst({
                where: {
                    legalName: dto.legalName,
                    NOT: { sellerId },
                },
            });

            if (existingLegalName) {
                errors.legalName = 'Unable to register this legal name';
            }

            // Validate business registration number uniqueness
            const existingRegNumber = await this.prisma.businessDetails.findFirst({
                where: {
                    businessRegistrationNumber: dto.businessRegistrationNumber,
                    NOT: { sellerId },
                },
            });

            if (existingRegNumber) {
                errors.brNumber = 'Unable to register this registration number';
            }

            // Validate PIC NIC uniqueness (if using NIC)
            if (dto.picIdType === IdType.NIC && dto.picNicNumber) {
                const existingPicNic = await this.prisma.businessDetails.findFirst({
                    where: {
                        picNicNumber: dto.picNicNumber,
                        NOT: { sellerId },
                    },
                });

                if (existingPicNic) {
                    errors.picNicNumber = 'Unable to register this NIC number';
                }
            }

            // Validate PIC Passport uniqueness (if using PASSPORT)
            if (dto.picIdType === IdType.PASSPORT && dto.picPassportNumber) {
                const existingPicPassport = await this.prisma.businessDetails.findFirst({
                    where: {
                        picPassportNumber: dto.picPassportNumber,
                        NOT: { sellerId },
                    },
                });

                if (existingPicPassport) {
                    errors.picPassportNumber = 'Unable to register this passport number';
                }
            }

            // Validate business WhatsApp verification
            const isWhatsappVerified = await this.whatsappVerificationService.isWhatsappVerified(
                dto.businessWhatsappNumber!,
                sellerId
            );

            if (!isWhatsappVerified) {
                errors.businessWhatsappNumber = 'Business WhatsApp number must be verified before submitting';
            }

            // Validate business registration certificate
            if (!files.businessRegistrationCert || files.businessRegistrationCert.length === 0) {
                errors.businessRegistrationCert = 'Business registration certificate is required';
            }

            // Validate PIC documents
            if (dto.picIdType === IdType.NIC) {
                if (!files.picNicFront || files.picNicFront.length === 0) {
                    errors.picNicFront = 'Person in charge NIC front side image is required';
                }
                if (!files.picNicBack || files.picNicBack.length === 0) {
                    errors.picNicBack = 'Person in charge NIC back side image is required';
                }
            }

            if (dto.picIdType === IdType.PASSPORT) {
                if (!files.picPassport || files.picPassport.length === 0) {
                    errors.picPassport = 'Person in charge passport image is required';
                }
            }
        }

        // If there are any validation errors, throw them all at once
        if (Object.keys(errors).length > 0) {
            throw new BadRequestException({
                message: 'Validation failed',
                statusCode: 400,
                error: 'Bad Request',
                errors,
            });
        }
    }

    /**
     * Upload files to S3 based on business type and ID type
     */
    private async uploadFiles(
        partnerId: string,
        businessType: BusinessType,
        sellerIdType: IdType | undefined,
        picIdType: IdType | undefined,
        files: any
    ): Promise<{
        sellerNicFront?: string;
        sellerNicBack?: string;
        sellerPassport?: string;
        businessRegistrationCert?: string;
        picNicFront?: string;
        picNicBack?: string;
        picPassport?: string;
    }> {
        const urls: any = {};

        try {
            if (businessType === BusinessType.LOCAL_SELLER) {
                // Only upload files matching the selected ID type
                if (sellerIdType === IdType.NIC) {
                    if (files.sellerNicFront && files.sellerNicFront[0]) {
                        urls.sellerNicFront = await this.s3Service.uploadNicFront(files.sellerNicFront[0], partnerId);
                    }
                    if (files.sellerNicBack && files.sellerNicBack[0]) {
                        urls.sellerNicBack = await this.s3Service.uploadNicBack(files.sellerNicBack[0], partnerId);
                    }
                } else if (sellerIdType === IdType.PASSPORT) {
                    if (files.sellerPassport && files.sellerPassport[0]) {
                        urls.sellerPassport = await this.s3Service.uploadPassport(files.sellerPassport[0], partnerId);
                    }
                }
            } else if (businessType === BusinessType.COMPANY) {
                // Upload business registration certificate
                if (files.businessRegistrationCert && files.businessRegistrationCert[0]) {
                    urls.businessRegistrationCert = await this.s3Service.uploadBusinessCertificate(
                        files.businessRegistrationCert[0],
                        partnerId
                    );
                }

                // Only upload PIC files matching the selected ID type
                if (picIdType === IdType.NIC) {
                    if (files.picNicFront && files.picNicFront[0]) {
                        urls.picNicFront = await this.s3Service.uploadPicNicFront(files.picNicFront[0], partnerId);
                    }
                    if (files.picNicBack && files.picNicBack[0]) {
                        urls.picNicBack = await this.s3Service.uploadPicNicBack(files.picNicBack[0], partnerId);
                    }
                } else if (picIdType === IdType.PASSPORT) {
                    if (files.picPassport && files.picPassport[0]) {
                        urls.picPassport = await this.s3Service.uploadPicPassport(files.picPassport[0], partnerId);
                    }
                }
            }

            return urls;
        } catch (error) {
            this.logger.error(`File upload failed: ${error.message}`, error.stack);
            throw new BadRequestException(`File upload failed: ${error.message}`);
        }
    }

    /**
     * Map to response DTO
     */
    private mapToResponse(businessDetails: any): BusinessDetailsResponseDto {
        return {
            id: businessDetails.id,
            partnerId: businessDetails.partnerId,
            storeId: businessDetails.storeId,
            businessType: businessDetails.businessType,

            // Local Seller fields
            sellerFullName: businessDetails.sellerFullName,
            sellerIdType: businessDetails.sellerIdType,
            sellerNicNumber: businessDetails.sellerNicNumber,
            sellerPassportNumber: businessDetails.sellerPassportNumber,
            sellerNicFrontUrl: businessDetails.sellerNicFrontUrl,
            sellerNicBackUrl: businessDetails.sellerNicBackUrl,
            sellerPassportUrl: businessDetails.sellerPassportUrl,
            sellerWhatsappNumber: businessDetails.sellerWhatsappNumber,
            sellerWhatsappVerified: businessDetails.sellerWhatsappVerified,

            // Company fields
            legalName: businessDetails.legalName,
            legalForm: businessDetails.legalForm,
            businessRegistrationNumber: businessDetails.businessRegistrationNumber,
            businessRegistrationCertUrl: businessDetails.businessRegistrationCertUrl,
            picFullName: businessDetails.picFullName,
            picIdType: businessDetails.picIdType,
            picNicNumber: businessDetails.picNicNumber,
            picPassportNumber: businessDetails.picPassportNumber,
            picNicFrontUrl: businessDetails.picNicFrontUrl,
            picNicBackUrl: businessDetails.picNicBackUrl,
            picPassportUrl: businessDetails.picPassportUrl,
            businessWhatsappNumber: businessDetails.businessWhatsappNumber,
            businessWhatsappVerified: businessDetails.businessWhatsappVerified,

            // Status and timestamps
            status: businessDetails.status,
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
            submittedAt: businessDetails.submittedAt,
            approvedAt: businessDetails.approvedAt,
            rejectedAt: businessDetails.rejectedAt,
        };
    }
}
