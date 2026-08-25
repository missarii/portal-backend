import {
    Injectable,
    Logger,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { S3Service } from '../../../common/services/s3.service';
import { RejectionReasonsService } from '../../rejection-reasons/rejection-reasons.service';
import { SellerEmailSenderService } from '../../../partners-auth/ecommerce/services/seller-email-sender.service';
import { SellerSmsService } from '../../../partners-auth/ecommerce/services/seller-sms.service';
import {
    RegistrationStatus,
    StoreStatus,
    BusinessDetailsStatus,
    BankDetailsStatus,
    AddressDetailsStatus,
    FieldReviewStatus,
    ReviewType,
    ReviewAction,
    ReviewStatus,
    Prisma,
} from '@prisma/client';
import { ListSellersQueryDto } from '../dto/list-sellers.dto';
import {
    ReviewStoreDto,
    ReviewBusinessDetailsDto,
    ReviewBankDetailsDto,
    ReviewAddressDetailsDto,
    FieldReviewDecisionDto,
} from '../dto/review-seller.dto';
import { ReassignSellerDto } from '../dto/claim-seller.dto';

// Constants for claim system
const MAX_ACTIVE_CLAIMS = 20;
const CLAIM_TIMEOUT_HOURS = 24;

/**
 * Seller Management Service
 * Handles admin operations for reviewing and managing sellers
 */
@Injectable()
export class SellerManagementService {
    private readonly logger = new Logger(SellerManagementService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly s3Service: S3Service,
        private readonly rejectionReasonsService: RejectionReasonsService,
        private readonly sellerEmailSenderService: SellerEmailSenderService,
        private readonly sellerSmsService: SellerSmsService,
    ) { }

    /**
     * List sellers with filtering and pagination
     * @param query - Filter and pagination options
     * @param adminId - Current admin ID (for claim filtering)
     */
    async listSellers(query: ListSellersQueryDto, adminId?: string) {
        const {
            status,
            search,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'desc',
            myClaims = false,
            startDate,
            endDate,
        } = query;

        // Auto-release expired claims before listing
        await this.releaseExpiredClaims();

        // Build where clause
        const where: any = {};

        // Filter by registration status
        if (status) {
            where.registrationStatus = status;

            // UNDER_REVIEW: Auto-filter to show only this admin's claimed sellers
            // (unless Super Admin viewing all, or using myClaims filter)
            if (status === 'UNDER_REVIEW' && adminId && !myClaims) {
                where.claimedBy = adminId;
            }
        } else {
            // By default, exclude INCOMPLETE sellers
            where.registrationStatus = { not: 'INCOMPLETE' };
        }

        // Filter by admin's claims only (explicit filter)
        if (myClaims && adminId) {
            where.claimedBy = adminId;
        }

        // Build filter conditions
        const andConditions: any[] = [];

        // Search by email, mobile, or store name
        if (search) {
            andConditions.push({
                OR: [
                    { email: { contains: search, mode: 'insensitive' } },
                    { mobile: { contains: search } },
                    { partnerId: { contains: search, mode: 'insensitive' } },
                    { store: { storeName: { contains: search, mode: 'insensitive' } } },
                ]
            });
        }

        // Date range filter - filter by submittedAt from any component
        if (startDate || endDate) {
            const dateFilter: any = {};
            if (startDate) {
                dateFilter.gte = new Date(startDate);
            }
            if (endDate) {
                dateFilter.lte = new Date(endDate);
            }

            andConditions.push({
                OR: [
                    { store: { submittedAt: dateFilter } },
                    { businessDetails: { submittedAt: dateFilter } },
                    { bankDetails: { submittedAt: dateFilter } },
                    { addressDetails: { submittedAt: dateFilter } },
                ]
            });
        }

        // Apply AND conditions for search and date filters
        if (andConditions.length > 0) {
            where.AND = andConditions;
        }

        // Get total count
        const total = await this.prisma.sellerAccount.count({ where });

        // Get sellers with related data
        const sellers = await this.prisma.sellerAccount.findMany({
            where,
            select: {
                id: true,
                partnerId: true,
                email: true,
                mobile: true,
                registrationStatus: true,
                createdAt: true,
                // Claim fields
                claimedBy: true,
                claimedByName: true,
                claimedAt: true,
                store: {
                    select: {
                        storeId: true,
                        storeName: true,
                        status: true,
                        submittedAt: true,
                        approvedAt: true,
                        rejectedAt: true,
                        resubmittedAt: true,
                    },
                },
                businessDetails: {
                    select: {
                        businessType: true,
                        status: true,
                        sellerFullName: true,
                        legalName: true,
                        submittedAt: true,
                        approvedAt: true,
                        rejectedAt: true,
                        resubmittedAt: true,
                    },
                },
                bankDetails: {
                    select: {
                        status: true,
                        accountHolderName: true,
                        submittedAt: true,
                        approvedAt: true,
                        rejectedAt: true,
                        resubmittedAt: true,
                    },
                },
                addressDetails: {
                    select: {
                        status: true,
                        submittedAt: true,
                        approvedAt: true,
                        rejectedAt: true,
                        resubmittedAt: true,
                    },
                },
            },
            orderBy: {
                [sortBy]: sortOrder,
            },
            skip: (page - 1) * limit,
            take: limit,
        });

        // Format response with claim info
        const formattedSellers = sellers.map((seller) => ({
            id: seller.id,
            partnerId: seller.partnerId,
            email: seller.email,
            mobile: seller.mobile,
            registrationStatus: seller.registrationStatus,
            sellerName:
                seller.businessDetails?.businessType === 'COMPANY'
                    ? seller.businessDetails?.legalName
                    : seller.businessDetails?.sellerFullName,
            storeName: seller.store?.storeName,
            storeStatus: seller.store?.status,
            businessDetailsStatus: seller.businessDetails?.status,
            bankDetailsStatus: seller.bankDetails?.status,
            addressDetailsStatus: seller.addressDetails?.status,
            createdAt: seller.createdAt,
            submittedAt:
                seller.store?.submittedAt ||
                seller.businessDetails?.submittedAt ||
                null,
            // Claim information
            claim: seller.claimedBy ? {
                claimedBy: seller.claimedBy,
                claimedByName: seller.claimedByName,
                claimedAt: seller.claimedAt,
                isClaimedByMe: seller.claimedBy === adminId,
            } : null,
        }));

        return {
            sellers: formattedSellers,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    /**
     * Get detailed seller information for review
     * Auto-claims the seller when admin views it (if PENDING or RESUBMITTED)
     */
    async getSellerDetails(sellerId: string, adminId?: string, adminName?: string, isSuperAdmin?: boolean) {
        // First get the seller to check status
        let seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: {
                    include: {
                        storeCategories: {
                            include: {
                                category: {
                                    select: {
                                        id: true,
                                        name: true,
                                        slug: true,
                                    },
                                },
                            },
                        },
                    },
                },
                businessDetails: true,
                bankDetails: {
                    include: {
                        bank: {
                            select: {
                                id: true,
                                name: true,
                                shortName: true,
                            },
                        },
                        branch: {
                            select: {
                                id: true,
                                name: true,
                                branchCode: true,
                            },
                        },
                    },
                },
                addressDetails: {
                    include: {
                        businessProvince: { select: { id: true, name: true } },
                        businessDistrict: { select: { id: true, name: true } },
                        businessCity: { select: { id: true, name: true } },
                        warehouseProvince: { select: { id: true, name: true } },
                        warehouseDistrict: { select: { id: true, name: true } },
                        warehouseCity: { select: { id: true, name: true } },
                        returnProvince: { select: { id: true, name: true } },
                        returnDistrict: { select: { id: true, name: true } },
                        returnCity: { select: { id: true, name: true } },
                    },
                },
                reviews: {
                    orderBy: { createdAt: 'desc' },
                    take: 10,
                    include: {
                        admin: {
                            select: {
                                adminId: true,
                                fullName: true,
                            },
                        },
                    },
                },
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        // Auto-claim logic: When admin views a PENDING or RESUBMITTED seller, auto-assign to them
        const claimableStatuses: RegistrationStatus[] = ['PENDING', 'RESUBMITTED'];
        if (adminId && adminName && claimableStatuses.includes(seller.registrationStatus)) {
            // Check if already claimed by another admin (and claim is not expired)
            if (seller.claimedBy && seller.claimedAt) {
                const claimAge = Date.now() - seller.claimedAt.getTime();
                const claimExpired = claimAge > CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000;

                if (!claimExpired && seller.claimedBy !== adminId && !isSuperAdmin) {
                    throw new ForbiddenException(
                        `This seller is already being reviewed by ${seller.claimedByName || 'another admin'}`,
                    );
                }
            }

            // Auto-claim: Set to UNDER_REVIEW and assign to this admin
            seller = await this.prisma.sellerAccount.update({
                where: { id: sellerId },
                data: {
                    registrationStatus: 'UNDER_REVIEW',
                    claimedBy: adminId,
                    claimedByName: adminName,
                    claimedAt: new Date(),
                },
                include: {
                    store: {
                        include: {
                            storeCategories: {
                                include: {
                                    category: {
                                        select: {
                                            id: true,
                                            name: true,
                                            slug: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                    businessDetails: true,
                    bankDetails: {
                        include: {
                            bank: {
                                select: {
                                    id: true,
                                    name: true,
                                    shortName: true,
                                },
                            },
                            branch: {
                                select: {
                                    id: true,
                                    name: true,
                                    branchCode: true,
                                },
                            },
                        },
                    },
                    addressDetails: {
                        include: {
                            businessProvince: { select: { id: true, name: true } },
                            businessDistrict: { select: { id: true, name: true } },
                            businessCity: { select: { id: true, name: true } },
                            warehouseProvince: { select: { id: true, name: true } },
                            warehouseDistrict: { select: { id: true, name: true } },
                            warehouseCity: { select: { id: true, name: true } },
                            returnProvince: { select: { id: true, name: true } },
                            returnDistrict: { select: { id: true, name: true } },
                            returnCity: { select: { id: true, name: true } },
                        },
                    },
                    reviews: {
                        orderBy: { createdAt: 'desc' },
                        take: 10,
                        include: {
                            admin: {
                                select: {
                                    adminId: true,
                                    fullName: true,
                                },
                            },
                        },
                    },
                },
            });

            this.logger.log(
                `Auto-claimed seller ${seller.partnerId} to admin ${adminName} (${adminId}) on view`,
            );
        }

        // Check if seller is claimed by another admin (for UNDER_REVIEW status)
        if (seller.registrationStatus === 'UNDER_REVIEW' && seller.claimedBy && adminId) {
            if (seller.claimedBy !== adminId && !isSuperAdmin) {
                throw new ForbiddenException(
                    `This seller is currently being reviewed by ${seller.claimedByName || 'another admin'}`,
                );
            }
        }

        return {
            id: seller.id,
            partnerId: seller.partnerId,
            email: seller.email,
            mobile: seller.mobile,
            mobileVerified: seller.mobileVerified,
            emailVerified: seller.emailVerified,
            registrationStatus: seller.registrationStatus,
            isRegistrationComplete: seller.isRegistrationComplete,
            createdAt: seller.createdAt,
            // Claim information
            claim: seller.claimedBy ? {
                claimedBy: seller.claimedBy,
                claimedByName: seller.claimedByName,
                claimedAt: seller.claimedAt,
                isClaimedByMe: seller.claimedBy === adminId,
            } : null,

            // Store Details
            store: seller.store
                ? {
                    id: seller.store.id,
                    storeId: seller.store.storeId,
                    storeName: seller.store.storeName,
                    storeNameEditedValue: seller.store.storeNameEditedValue,
                    description: seller.store.description,
                    categories: seller.store.storeCategories.map((sc) => sc.category),
                    logo: seller.store.logo,
                    banner: seller.store.banner,
                    status: seller.store.status,
                    submittedAt: seller.store.submittedAt,
                    approvedAt: seller.store.approvedAt,
                    rejectedAt: seller.store.rejectedAt,
                    resubmittedAt: seller.store.resubmittedAt,
                    // Field review status
                    storeNameReviewStatus: seller.store.storeNameReviewStatus,
                    storeNameReviewReasons: seller.store.storeNameReviewReasons,
                    storeNameCustomReason: seller.store.storeNameCustomReason,
                    reviewedBy: seller.store.reviewedBy,
                    reviewedAt: seller.store.reviewedAt,
                    reviewNotes: seller.store.reviewNotes,
                }
                : null,

            // Business Details
            businessDetails: seller.businessDetails
                ? {
                    id: seller.businessDetails.id,
                    partnerId: seller.businessDetails.partnerId,
                    storeId: seller.businessDetails.storeId,
                    businessType: seller.businessDetails.businessType,
                    status: seller.businessDetails.status,
                    submittedAt: seller.businessDetails.submittedAt,
                    approvedAt: seller.businessDetails.approvedAt,
                    rejectedAt: seller.businessDetails.rejectedAt,
                    resubmittedAt: seller.businessDetails.resubmittedAt,
                    reviewedBy: seller.businessDetails.reviewedBy,
                    reviewedAt: seller.businessDetails.reviewedAt,
                    reviewNotes: seller.businessDetails.reviewNotes,

                    // LOCAL SELLER fields
                    ...(seller.businessDetails.businessType === 'LOCAL_SELLER' && {
                        sellerFullName: seller.businessDetails.sellerFullName,
                        sellerIdType: seller.businessDetails.sellerIdType,
                        sellerNicNumber: seller.businessDetails.sellerNicNumber,
                        sellerPassportNumber: seller.businessDetails.sellerPassportNumber,
                        sellerNicFrontUrl: seller.businessDetails.sellerNicFrontUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.sellerNicFrontUrl)
                            : null,
                        sellerNicFrontDownloadUrl: seller.businessDetails.sellerNicFrontUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.sellerNicFrontUrl,
                                  this.documentFileName('nic-front', seller.businessDetails.sellerNicFrontUrl),
                              )
                            : null,
                        sellerNicBackUrl: seller.businessDetails.sellerNicBackUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.sellerNicBackUrl)
                            : null,
                        sellerNicBackDownloadUrl: seller.businessDetails.sellerNicBackUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.sellerNicBackUrl,
                                  this.documentFileName('nic-back', seller.businessDetails.sellerNicBackUrl),
                              )
                            : null,
                        sellerPassportUrl: seller.businessDetails.sellerPassportUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.sellerPassportUrl)
                            : null,
                        sellerPassportDownloadUrl: seller.businessDetails.sellerPassportUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.sellerPassportUrl,
                                  this.documentFileName('passport', seller.businessDetails.sellerPassportUrl),
                              )
                            : null,
                        sellerWhatsappNumber: seller.businessDetails.sellerWhatsappNumber,
                        sellerWhatsappVerified:
                            seller.businessDetails.sellerWhatsappVerified,
                        // Field review statuses
                        sellerFullNameReviewStatus:
                            seller.businessDetails.sellerFullNameReviewStatus,
                        sellerFullNameReviewReasons:
                            seller.businessDetails.sellerFullNameReviewReasons,
                        sellerFullNameCustomReason:
                            seller.businessDetails.sellerFullNameCustomReason,
                        sellerNicNumberReviewStatus:
                            seller.businessDetails.sellerNicNumberReviewStatus,
                        sellerNicNumberReviewReasons:
                            seller.businessDetails.sellerNicNumberReviewReasons,
                        sellerNicNumberCustomReason:
                            seller.businessDetails.sellerNicNumberCustomReason,
                        sellerPassportNumberReviewStatus:
                            seller.businessDetails.sellerPassportNumberReviewStatus,
                        sellerPassportNumberReviewReasons:
                            seller.businessDetails.sellerPassportNumberReviewReasons,
                        sellerPassportNumberCustomReason:
                            seller.businessDetails.sellerPassportNumberCustomReason,
                        sellerNicFrontReviewStatus:
                            seller.businessDetails.sellerNicFrontReviewStatus,
                        sellerNicFrontReviewReasons:
                            seller.businessDetails.sellerNicFrontReviewReasons,
                        sellerNicFrontCustomReason:
                            seller.businessDetails.sellerNicFrontCustomReason,
                        sellerNicBackReviewStatus:
                            seller.businessDetails.sellerNicBackReviewStatus,
                        sellerNicBackReviewReasons:
                            seller.businessDetails.sellerNicBackReviewReasons,
                        sellerNicBackCustomReason:
                            seller.businessDetails.sellerNicBackCustomReason,
                        sellerPassportReviewStatus:
                            seller.businessDetails.sellerPassportReviewStatus,
                        sellerPassportReviewReasons:
                            seller.businessDetails.sellerPassportReviewReasons,
                        sellerPassportCustomReason:
                            seller.businessDetails.sellerPassportCustomReason,
                    }),

                    // COMPANY fields
                    ...(seller.businessDetails.businessType === 'COMPANY' && {
                        legalName: seller.businessDetails.legalName,
                        legalForm: seller.businessDetails.legalForm,
                        businessRegistrationNumber:
                            seller.businessDetails.businessRegistrationNumber,
                        businessRegistrationCertUrl: seller.businessDetails.businessRegistrationCertUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.businessRegistrationCertUrl)
                            : null,
                        businessRegistrationCertDownloadUrl: seller.businessDetails.businessRegistrationCertUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.businessRegistrationCertUrl,
                                  this.documentFileName('business-registration-cert', seller.businessDetails.businessRegistrationCertUrl),
                              )
                            : null,
                        picFullName: seller.businessDetails.picFullName,
                        picIdType: seller.businessDetails.picIdType,
                        picNicNumber: seller.businessDetails.picNicNumber,
                        picPassportNumber: seller.businessDetails.picPassportNumber,
                        picNicFrontUrl: seller.businessDetails.picNicFrontUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.picNicFrontUrl)
                            : null,
                        picNicFrontDownloadUrl: seller.businessDetails.picNicFrontUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.picNicFrontUrl,
                                  this.documentFileName('pic-nic-front', seller.businessDetails.picNicFrontUrl),
                              )
                            : null,
                        picNicBackUrl: seller.businessDetails.picNicBackUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.picNicBackUrl)
                            : null,
                        picNicBackDownloadUrl: seller.businessDetails.picNicBackUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.picNicBackUrl,
                                  this.documentFileName('pic-nic-back', seller.businessDetails.picNicBackUrl),
                              )
                            : null,
                        picPassportUrl: seller.businessDetails.picPassportUrl
                            ? await this.s3Service.getSignedUrl(seller.businessDetails.picPassportUrl)
                            : null,
                        picPassportDownloadUrl: seller.businessDetails.picPassportUrl
                            ? await this.s3Service.getSignedDownloadUrl(
                                  seller.businessDetails.picPassportUrl,
                                  this.documentFileName('pic-passport', seller.businessDetails.picPassportUrl),
                              )
                            : null,
                        businessWhatsappNumber:
                            seller.businessDetails.businessWhatsappNumber,
                        businessWhatsappVerified:
                            seller.businessDetails.businessWhatsappVerified,
                        // Field review statuses
                        legalNameReviewStatus:
                            seller.businessDetails.legalNameReviewStatus,
                        legalNameReviewReasons:
                            seller.businessDetails.legalNameReviewReasons,
                        legalNameCustomReason:
                            seller.businessDetails.legalNameCustomReason,
                        legalFormReviewStatus:
                            seller.businessDetails.legalFormReviewStatus,
                        legalFormReviewReasons:
                            seller.businessDetails.legalFormReviewReasons,
                        legalFormCustomReason:
                            seller.businessDetails.legalFormCustomReason,
                        businessRegNumberReviewStatus:
                            seller.businessDetails.businessRegNumberReviewStatus,
                        businessRegNumberReviewReasons:
                            seller.businessDetails.businessRegNumberReviewReasons,
                        businessRegNumberCustomReason:
                            seller.businessDetails.businessRegNumberCustomReason,
                        businessRegCertReviewStatus:
                            seller.businessDetails.businessRegCertReviewStatus,
                        businessRegCertReviewReasons:
                            seller.businessDetails.businessRegCertReviewReasons,
                        businessRegCertCustomReason:
                            seller.businessDetails.businessRegCertCustomReason,
                        picFullNameReviewStatus:
                            seller.businessDetails.picFullNameReviewStatus,
                        picFullNameReviewReasons:
                            seller.businessDetails.picFullNameReviewReasons,
                        picFullNameCustomReason:
                            seller.businessDetails.picFullNameCustomReason,
                        picNicNumberReviewStatus:
                            seller.businessDetails.picNicNumberReviewStatus,
                        picNicNumberReviewReasons:
                            seller.businessDetails.picNicNumberReviewReasons,
                        picNicNumberCustomReason:
                            seller.businessDetails.picNicNumberCustomReason,
                        picPassportNumberReviewStatus:
                            seller.businessDetails.picPassportNumberReviewStatus,
                        picPassportNumberReviewReasons:
                            seller.businessDetails.picPassportNumberReviewReasons,
                        picPassportNumberCustomReason:
                            seller.businessDetails.picPassportNumberCustomReason,
                        picNicFrontReviewStatus:
                            seller.businessDetails.picNicFrontReviewStatus,
                        picNicFrontReviewReasons:
                            seller.businessDetails.picNicFrontReviewReasons,
                        picNicFrontCustomReason:
                            seller.businessDetails.picNicFrontCustomReason,
                        picNicBackReviewStatus:
                            seller.businessDetails.picNicBackReviewStatus,
                        picNicBackReviewReasons:
                            seller.businessDetails.picNicBackReviewReasons,
                        picNicBackCustomReason:
                            seller.businessDetails.picNicBackCustomReason,
                        picPassportReviewStatus:
                            seller.businessDetails.picPassportReviewStatus,
                        picPassportReviewReasons:
                            seller.businessDetails.picPassportReviewReasons,
                        picPassportCustomReason:
                            seller.businessDetails.picPassportCustomReason,
                    }),
                }
                : null,

            // Bank Details
            bankDetails: seller.bankDetails
                ? {
                    id: seller.bankDetails.id,
                    partnerId: seller.bankDetails.partnerId,
                    storeId: seller.bankDetails.storeId,
                    accountHolderName: seller.bankDetails.accountHolderName,
                    accountNumber: seller.bankDetails.accountNumber,
                    bank: seller.bankDetails.bank,
                    branch: seller.bankDetails.branch,
                    bankStatementUrl: seller.bankDetails.bankStatementUrl
                        ? await this.s3Service.getSignedUrl(seller.bankDetails.bankStatementUrl)
                        : null,
                    bankStatementDownloadUrl: seller.bankDetails.bankStatementUrl
                        ? await this.s3Service.getSignedDownloadUrl(
                              seller.bankDetails.bankStatementUrl,
                              this.documentFileName('bank-statement', seller.bankDetails.bankStatementUrl),
                          )
                        : null,
                    status: seller.bankDetails.status,
                    submittedAt: seller.bankDetails.submittedAt,
                    approvedAt: seller.bankDetails.approvedAt,
                    rejectedAt: seller.bankDetails.rejectedAt,
                    resubmittedAt: seller.bankDetails.resubmittedAt,
                    reviewedBy: seller.bankDetails.reviewedBy,
                    reviewedAt: seller.bankDetails.reviewedAt,
                    reviewNotes: seller.bankDetails.reviewNotes,
                    // Field review statuses
                    accountHolderNameReviewStatus:
                        seller.bankDetails.accountHolderNameReviewStatus,
                    accountHolderNameReviewReasons:
                        seller.bankDetails.accountHolderNameReviewReasons,
                    accountHolderNameCustomReason:
                        seller.bankDetails.accountHolderNameCustomReason,
                    accountNumberReviewStatus:
                        seller.bankDetails.accountNumberReviewStatus,
                    accountNumberReviewReasons:
                        seller.bankDetails.accountNumberReviewReasons,
                    accountNumberCustomReason:
                        seller.bankDetails.accountNumberCustomReason,
                    bankNameReviewStatus: seller.bankDetails.bankNameReviewStatus,
                    bankNameReviewReasons: seller.bankDetails.bankNameReviewReasons,
                    bankNameCustomReason: seller.bankDetails.bankNameCustomReason,
                    branchNameReviewStatus: seller.bankDetails.branchNameReviewStatus,
                    branchNameReviewReasons: seller.bankDetails.branchNameReviewReasons,
                    branchNameCustomReason: seller.bankDetails.branchNameCustomReason,
                    bankStatementReviewStatus:
                        seller.bankDetails.bankStatementReviewStatus,
                    bankStatementReviewReasons:
                        seller.bankDetails.bankStatementReviewReasons,
                    bankStatementCustomReason:
                        seller.bankDetails.bankStatementCustomReason,
                }
                : null,

            // Address Details
            addressDetails: seller.addressDetails
                ? {
                    id: seller.addressDetails.id,
                    // Business Address
                    businessContactName: seller.addressDetails.businessContactName,
                    businessContactNumber: seller.addressDetails.businessContactNumber,
                    businessAddressLine1: seller.addressDetails.businessAddressLine1,
                    businessAddressLine2: seller.addressDetails.businessAddressLine2,
                    businessLatitude: seller.addressDetails.businessLatitude ? Number(seller.addressDetails.businessLatitude) : null,
                    businessLongitude: seller.addressDetails.businessLongitude ? Number(seller.addressDetails.businessLongitude) : null,
                    businessProvince: seller.addressDetails.businessProvince,
                    businessDistrict: seller.addressDetails.businessDistrict,
                    businessCity: seller.addressDetails.businessCity,
                    // Warehouse Address
                    isWarehouseSameAsBusiness: seller.addressDetails.isWarehouseSameAsBusiness,
                    warehouseContactName: seller.addressDetails.warehouseContactName,
                    warehouseContactNumber: seller.addressDetails.warehouseContactNumber,
                    warehouseAddressLine1: seller.addressDetails.warehouseAddressLine1,
                    warehouseAddressLine2: seller.addressDetails.warehouseAddressLine2,
                    warehouseLatitude: seller.addressDetails.warehouseLatitude ? Number(seller.addressDetails.warehouseLatitude) : null,
                    warehouseLongitude: seller.addressDetails.warehouseLongitude ? Number(seller.addressDetails.warehouseLongitude) : null,
                    warehouseProvince: seller.addressDetails.warehouseProvince,
                    warehouseDistrict: seller.addressDetails.warehouseDistrict,
                    warehouseCity: seller.addressDetails.warehouseCity,
                    // Return Address
                    isReturnSameAsBusiness: seller.addressDetails.isReturnSameAsBusiness,
                    returnContactName: seller.addressDetails.returnContactName,
                    returnContactNumber: seller.addressDetails.returnContactNumber,
                    returnAddressLine1: seller.addressDetails.returnAddressLine1,
                    returnAddressLine2: seller.addressDetails.returnAddressLine2,
                    returnLatitude: seller.addressDetails.returnLatitude ? Number(seller.addressDetails.returnLatitude) : null,
                    returnLongitude: seller.addressDetails.returnLongitude ? Number(seller.addressDetails.returnLongitude) : null,
                    returnProvince: seller.addressDetails.returnProvince,
                    returnDistrict: seller.addressDetails.returnDistrict,
                    returnCity: seller.addressDetails.returnCity,
                    // Admin review status
                    addressReviewStatus: seller.addressDetails.addressReviewStatus,
                    addressRejectReasonId: seller.addressDetails.addressRejectReasonId,
                    addressCustomReason: seller.addressDetails.addressCustomReason,
                    adminComments: seller.addressDetails.adminCommands,
                    status: seller.addressDetails.status,
                    submittedAt: seller.addressDetails.submittedAt,
                    approvedAt: seller.addressDetails.approvedAt,
                    rejectedAt: seller.addressDetails.rejectedAt,
                    resubmittedAt: seller.addressDetails.resubmittedAt,
                }
                : null,

            // Review history
            reviews: seller.reviews.map((review) => ({
                id: review.id,
                reviewType: review.reviewType,
                reviewAction: review.reviewAction,
                overallStatus: review.overallStatus,
                fieldDecisions: review.fieldDecisions,
                adminNotes: review.adminNotes,
                admin: review.admin,
                createdAt: review.createdAt,
            })),
        };
    }

    /**
     * Send reminder email and SMS to incomplete seller
     * @param sellerId - Seller ID
     * @param adminId - Admin ID (for logging)
     * @param adminDbId - Admin database ID (for logging)
     */
    async sendReminder(sellerId: string, adminId: string, adminDbId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                id: true,
                partnerId: true,
                email: true,
                mobile: true,
                registrationStatus: true,
                isRegistrationComplete: true,
                createdAt: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (seller.isRegistrationComplete) {
            throw new BadRequestException('Seller registration is already complete');
        }

        if (seller.registrationStatus === 'APPROVED') {
            throw new BadRequestException('Seller is already approved');
        }

        if (!seller.email || !seller.mobile) {
            throw new BadRequestException('Seller email or mobile not found');
        }

        // Check cooldown using raw query (configurable via environment)
        const reminderCooldownDays = parseInt(process.env.REMINDER_COOLDOWN_DAYS || '7');

        // Skip cooldown check if set to 0 (for testing)
        if (reminderCooldownDays > 0) {
            const reminderCheck = await this.prisma.$queryRaw<Array<{ lastReminderSentAt: Date | null }>>`
                SELECT "lastReminderSentAt" FROM "seller_accounts" WHERE "id" = ${sellerId}
            `;

            if (reminderCheck[0]?.lastReminderSentAt) {
                const lastReminderDate = new Date(reminderCheck[0].lastReminderSentAt);
                const daysSinceLastReminder = Math.floor(
                    (Date.now() - lastReminderDate.getTime()) / (1000 * 60 * 60 * 24)
                );

                if (daysSinceLastReminder < reminderCooldownDays) {
                    const daysRemaining = reminderCooldownDays - daysSinceLastReminder;
                    throw new BadRequestException(
                        `Reminder can only be sent once every ${reminderCooldownDays} days. Please wait ${daysRemaining} more day(s).`
                    );
                }
            }
        }

        try {
            // Send reminder email
            const emailSent = await this.sellerEmailSenderService.sendReminderEmail(seller.email);

            // Send reminder SMS
            const smsSent = await this.sellerSmsService.sendSellerReminderSms(seller.mobile);

            // Update lastReminderSentAt using raw query
            await this.prisma.$executeRaw`
                UPDATE "seller_accounts" 
                SET "lastReminderSentAt" = ${new Date()} 
                WHERE "id" = ${sellerId}
            `;

            this.logger.log(
                `Reminder sent to seller ${seller.partnerId} by admin ${adminId}: Email=${emailSent}, SMS=${smsSent}`,
            );

            return {
                message: 'Reminder sent successfully',
                seller: {
                    partnerId: seller.partnerId,
                    email: seller.email,
                    mobile: seller.mobile,
                },
                notifications: {
                    emailSent,
                    smsSent,
                },
                nextReminderAllowedAt: new Date(Date.now() + reminderCooldownDays * 24 * 60 * 60 * 1000),
            };
        } catch (error) {
            this.logger.error(`Failed to send reminder to seller ${seller.partnerId}:`, error.message);
            throw new BadRequestException('Failed to send reminder');
        }
    }

    /**
     * Delete incomplete seller account
     * @param sellerId - Seller ID
     * @param adminId - Admin ID (for logging)
     * @param adminDbId - Admin database ID (for logging)
     */
    async deleteSeller(sellerId: string, adminId: string, adminDbId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                id: true,
                partnerId: true,
                email: true,
                mobile: true,
                registrationStatus: true,
                isRegistrationComplete: true,
                createdAt: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (seller.isRegistrationComplete) {
            throw new BadRequestException('Cannot delete seller: Registration is already complete');
        }

        if (seller.registrationStatus === 'APPROVED') {
            throw new BadRequestException('Cannot delete seller: Seller is already approved');
        }

        // Only allow deletion of INCOMPLETE, PENDING, REJECTED, or RESUBMITTED sellers
        const allowedStatuses = ['INCOMPLETE', 'PENDING', 'REJECTED', 'RESUBMITTED', 'UNDER_REVIEW'];
        if (!allowedStatuses.includes(seller.registrationStatus)) {
            throw new BadRequestException(`Cannot delete seller with status: ${seller.registrationStatus}`);
        }

        // Check minimum age requirement (configurable via environment)
        const minAccountAgeDays = parseInt(process.env.MIN_ACCOUNT_AGE_FOR_DELETE_DAYS || '90');

        // Skip age check if set to 0 (for testing)
        if (minAccountAgeDays > 0) {
            const daysSinceCreation = Math.floor(
                (Date.now() - seller.createdAt.getTime()) / (1000 * 60 * 60 * 24)
            );

            if (daysSinceCreation < minAccountAgeDays) {
                const daysRemaining = minAccountAgeDays - daysSinceCreation;
                throw new BadRequestException(
                    `Cannot delete seller: Account must be at least ${minAccountAgeDays} days old. Please wait ${daysRemaining} more day(s).`
                );
            }
        }

        try {
            // Delete seller account (cascade will delete related records)
            await this.prisma.sellerAccount.delete({
                where: { id: sellerId },
            });

            this.logger.log(
                `Seller ${seller.partnerId} deleted by admin ${adminId}. Status was: ${seller.registrationStatus}`,
            );

            return {
                message: 'Seller deleted successfully',
                deletedSeller: {
                    partnerId: seller.partnerId,
                    email: seller.email,
                    mobile: seller.mobile,
                    registrationStatus: seller.registrationStatus,
                    createdAt: seller.createdAt,
                },
                deletedBy: {
                    adminId,
                    deletedAt: new Date(),
                },
            };
        } catch (error) {
            this.logger.error(`Failed to delete seller ${seller.partnerId}:`, error.message);
            throw new BadRequestException('Failed to delete seller');
        }
    }

    /**
     * Review store details
     */
    async reviewStore(
        sellerId: string,
        dto: ReviewStoreDto,
        adminId: string,
        adminDbId: string,
    ) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { store: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (!seller.store) {
            throw new NotFoundException('Store not found for this seller');
        }

        const { action, editedStoreName, storeNameRejectReasons, storeNameReasonIds, storeNameCustomReason } = dto;

        this.logger.log(`=== REVIEW STORE CALLED ===`);
        this.logger.log(`Full DTO: ${JSON.stringify(dto)}`);
        this.logger.log(`action: ${action}`);
        this.logger.log(`storeNameReasonIds: ${JSON.stringify(storeNameReasonIds)}`);
        this.logger.log(`storeNameReasonIds type: ${typeof storeNameReasonIds}`);
        this.logger.log(`storeNameReasonIds is array: ${Array.isArray(storeNameReasonIds)}`);
        this.logger.log(`storeNameCustomReason: ${storeNameCustomReason}`);

        // Validate action-specific requirements
        if (action === 'EDIT_AND_APPROVE' && !editedStoreName) {
            throw new BadRequestException(
                'Edited store name is required for EDIT_AND_APPROVE action',
            );
        }

        if (action === 'REJECT' && !storeNameRejectReasons?.length && !storeNameReasonIds?.length && !storeNameCustomReason) {
            throw new BadRequestException(
                'At least one rejection reason is required for REJECT action',
            );
        }

        // Prepare update data based on action
        let storeUpdateData: any = {
            reviewedBy: adminId,
            reviewedAt: new Date(),
        };

        // Prepare variables used after switch for creating review record
        let storeRejectionReasons: Array<{ id?: string; code?: string | null; label: string }> = [];
        let storeReviewReasonsForStoreModel: string[] = [];

        let reviewAction: ReviewAction;
        let reviewStatus: ReviewStatus;
        let newStoreStatus: StoreStatus;

        switch (action) {
            case 'APPROVE':
                storeUpdateData = {
                    ...storeUpdateData,
                    status: 'APPROVED' as StoreStatus,
                    storeNameReviewStatus: 'APPROVED' as FieldReviewStatus,
                    storeNameReviewReasons: [],
                    storeNameCustomReason: null,
                    approvedAt: new Date(),
                    rejectedAt: null,
                };
                reviewAction = 'APPROVED';
                reviewStatus = 'APPROVED';
                newStoreStatus = 'APPROVED';
                break;

            case 'EDIT_AND_APPROVE':
                storeUpdateData = {
                    ...storeUpdateData,
                    status: 'APPROVED' as StoreStatus,
                    storeNameReviewStatus: 'APPROVED' as FieldReviewStatus,
                    storeNameEditedValue: editedStoreName,
                    storeName: editedStoreName, // Actually update the store name
                    storeNameLower: editedStoreName?.toLowerCase(),
                    storeNameReviewReasons: [],
                    storeNameCustomReason: null,
                    approvedAt: new Date(),
                    rejectedAt: null,
                };
                reviewAction = 'EDITED_AND_APPROVED';
                reviewStatus = 'APPROVED';
                newStoreStatus = 'APPROVED';
                break;

            case 'REJECT':
                // Prepare admin command entry summarizing the rejection
                const existingStoreCommands = Array.isArray(seller.store?.adminCommands)
                    ? (seller.store!.adminCommands as any[])
                    : [];

                // Load active store reasons once and build a map for code->label lookup
                const storeReasonResponse = await this.rejectionReasonsService.list('STORE', 'storeName');
                const storeReasonRows = storeReasonResponse.STORE?.storeName || [];
                const storeReasonMap = storeReasonRows.reduce((m, r) => ({ ...m, [r.code as any]: r.label }), {} as Record<string, string>);

                // Resolve reasons (support reasonIds first, fallback to codes)
                let storeRejectionReasons: Array<{ id?: string; code?: string | null; label: string }> = [];
                let storeReviewReasonsForStoreModel: string[] = [];

                this.logger.log(`=== REJECT STORE DEBUG ===`);
                this.logger.log(`storeNameReasonIds: ${JSON.stringify(storeNameReasonIds)}`);
                this.logger.log(`storeNameReasonIds length: ${storeNameReasonIds?.length}`);
                this.logger.log(`storeNameReasonIds truthy: ${!!(storeNameReasonIds && storeNameReasonIds.length)}`);

                if (storeNameReasonIds && storeNameReasonIds.length) {
                    this.logger.log(`Entering IF block - fetching reasons by IDs`);
                    // Fetch by ids and validate section & field
                    const rowsById = await this.rejectionReasonsService.findByIds(storeNameReasonIds);
                    this.logger.log(`Fetched ${rowsById.length} reasons from DB: ${JSON.stringify(rowsById)}`);

                    const missingIds = storeNameReasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason ids for storeName: ${missingIds.join(',')}`);
                    }

                    // Ensure rows belong to STORE / storeName
                    const invalidRows = rowsById.filter((r) => r.section !== 'STORE' || r.fieldName !== 'storeName');
                    if (invalidRows.length > 0) {
                        throw new BadRequestException('One or more selected rejection reasons are not valid for storeName');
                    }

                    storeRejectionReasons = rowsById.map((r) => ({ id: r.id, code: r.code || null, label: r.label }));
                    this.logger.log(`Built storeRejectionReasons: ${JSON.stringify(storeRejectionReasons)}`);
                    storeReviewReasonsForStoreModel = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else {
                    this.logger.log(`Entering ELSE block - using legacy path`);
                    // Map reason codes to labeled objects for storeName (legacy path)
                    storeRejectionReasons = (storeNameRejectReasons || []).map((code) => ({
                        code,
                        label: storeReasonMap[code] || code,
                    }));

                    // Validate selected store reason codes exist in DB (if any)
                    const validStoreCodes = Object.keys(storeReasonMap);
                    const invalidStoreCodes = (storeNameRejectReasons || []).filter((c) => !validStoreCodes.includes(c));
                    if (invalidStoreCodes.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason codes for storeName: ${invalidStoreCodes.join(',')}`);
                    }

                    storeReviewReasonsForStoreModel = storeNameRejectReasons || [];
                }

                this.logger.log(`Final storeRejectionReasons before storing: ${JSON.stringify(storeRejectionReasons)}`);

                const storeRejectEntry = {
                    command: 'REJECT_STORE_NAME',
                    field: 'storeName',
                    reasons: storeRejectionReasons,
                    customReason: storeNameCustomReason || null,
                    commandedAt: new Date(),
                    commandedByAdminId: adminId,
                    commandedBy: adminDbId,
                };

                // Remove any existing commands for the same field (storeName) before adding the new one
                const filteredExistingStoreCommands = existingStoreCommands.filter(
                    (c) => !(c && (c as any).field === 'storeName'),
                );

                storeUpdateData = {
                    ...storeUpdateData,
                    status: 'REJECTED' as StoreStatus,
                    storeNameReviewStatus: 'REJECTED' as FieldReviewStatus,
                    storeNameReviewReasons: storeReviewReasonsForStoreModel || [],
                    storeNameCustomReason: storeNameCustomReason || null,
                    rejectedAt: new Date(),
                    approvedAt: null,
                    adminCommands: [...filteredExistingStoreCommands, storeRejectEntry],
                };
                reviewAction = 'REJECTED';
                reviewStatus = 'REJECTED';
                newStoreStatus = 'REJECTED';
                break;

            default:
                throw new BadRequestException('Invalid action');
        }

        // Update store and create review record in transaction
        const result = await this.prisma.$transaction(async (tx) => {
            // Update store
            const updatedStore = await tx.store.update({
                where: { id: seller.store!.id },
                data: storeUpdateData,
            });

            // Create review record
            const review = await tx.sellerReview.create({
                data: {
                    sellerId: seller.id,
                    adminId: adminDbId,
                    reviewType: 'STORE' as ReviewType,
                    reviewAction,
                    fieldDecisions: {
                        storeName: {
                            status: action === 'REJECT' ? 'REJECTED' : 'APPROVED',
                            editedValue: editedStoreName || null,
                            reasons: storeRejectionReasons,
                            customReason: storeNameCustomReason || null,
                        },
                    },
                    overallStatus: reviewStatus,
                    adminNotes: dto.storeNameCustomReason || null,
                },
            });

            this.logger.debug(`Created review with fieldDecisions: ${JSON.stringify(review.fieldDecisions)}`);
            this.logger.debug(`storeRejectionReasons being stored: ${JSON.stringify(storeRejectionReasons)}`);

            // Update seller registration status based on overall progress
            // Returns notification info to be sent AFTER transaction
            const notificationInfo = await this.updateRegistrationStatus(tx, seller.id);

            return { store: updatedStore, review, notificationInfo };
        });

        // Send notifications AFTER transaction completes (outside transaction scope)
        if (result.notificationInfo?.shouldNotify) {
            await this.sendRegistrationNotification(
                result.notificationInfo.sellerId,
                result.notificationInfo.shouldNotify,
            );
        }

        this.logger.log(
            `Store reviewed for seller ${seller.partnerId} by admin ${adminId}: ${action}`,
        );

        return {
            message: `Store ${action.toLowerCase().replace('_', ' ')} successfully`,
            store: {
                id: result.store.id,
                storeId: result.store.storeId,
                storeName: result.store.storeName,
                status: result.store.status,
                storeNameReviewStatus: result.store.storeNameReviewStatus,
            },
            reviewId: result.review.id,
        };
    }

    /**
     * Review business details
     */
    async reviewBusinessDetails(
        sellerId: string,
        dto: ReviewBusinessDetailsDto,
        adminId: string,
        adminDbId: string,
    ) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { businessDetails: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (!seller.businessDetails) {
            throw new NotFoundException('Business details not found for this seller');
        }

        const { fieldDecisions, notes } = dto;

        // Build update data from field decisions
        const updateData: any = {
            reviewedBy: adminId,
            reviewedAt: new Date(),
            reviewNotes: notes || null,
        };

        // Track if any field is rejected
        let hasRejected = false;
        let allApproved = true;

        // Prepare to collect adminCommands entries for rejections
        const existingBusinessCommands = Array.isArray(seller.businessDetails?.adminCommands)
            ? (seller.businessDetails!.adminCommands as any[])
            : [];
        const businessRejectCommands: any[] = [];

        // Keep processed decisions to persist into the review record (so reasons include labels and ids)
        const processedFieldDecisions: Record<string, any> = {};

        const EDITABLE_BUSINESS_FIELDS = [
            'sellerFullName', 'sellerNicNumber', 'sellerPassportNumber',
            'picFullName', 'picNicNumber', 'picPassportNumber',
            'legalName', 'legalForm', 'businessRegistrationNumber',
        ];

        // Process each field decision
        for (const decision of fieldDecisions) {
            const { fieldName, status, rejectReasons, customReason, editedValue } = decision;

            // Map field names to database columns
            const fieldMapping = this.getBusinessDetailsFieldMapping(fieldName);
            if (!fieldMapping) {
                throw new BadRequestException(`Invalid field name: ${fieldName}`);
            }

            // Initialize with defaults — EDIT_AND_APPROVE is stored as APPROVED in DB
            updateData[`${fieldMapping}ReviewStatus`] = status === 'EDIT_AND_APPROVE' ? FieldReviewStatus.APPROVED : status;
            updateData[`${fieldMapping}ReviewReasons`] = rejectReasons || [];
            updateData[`${fieldMapping}CustomReason`] = customReason || null;

            if (status === 'REJECTED') {
                hasRejected = true;
                allApproved = false;

                // Support reasonIds first, then fallback to legacy rejectReasons (codes)
                let businessRejectionReasons: Array<{ id?: string; code?: string | null; label: string }> = [];
                let codesForStoreModel: string[] = [];

                if (decision.reasonIds && decision.reasonIds.length) {
                    const rowsById = await this.rejectionReasonsService.findByIds(decision.reasonIds);
                    const missingIds = decision.reasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason ids for ${fieldName}: ${missingIds.join(',')}`);
                    }

                    // Ensure rows belong to BUSINESS_DETAILS and correct field
                    const invalidRows = rowsById.filter((r) => r.section !== 'BUSINESS_DETAILS' || r.fieldName !== fieldName);
                    if (invalidRows.length > 0) {
                        throw new BadRequestException(`One or more selected rejection reasons are not valid for ${fieldName}`);
                    }

                    businessRejectionReasons = rowsById.map((r) => ({ id: r.id, code: r.code || null, label: r.label }));
                    codesForStoreModel = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else {
                    // Load active reasons for this business field
                    const businessReasonResponse = await this.rejectionReasonsService.list('BUSINESS_DETAILS', fieldName);
                    const businessReasonRows = businessReasonResponse.BUSINESS_DETAILS?.[fieldName] || [];
                    const businessReasonMap = businessReasonRows.reduce((m, r) => ({ ...m, [r.code as any]: r.label }), {} as Record<string, string>);

                    // Append a rejection summary for this field (include labeled reasons)
                    businessRejectionReasons = (rejectReasons || []).map((code) => ({
                        code,
                        label: businessReasonMap[code] || code,
                    }));

                    // Validate selected codes exist in DB (active)
                    const validBusinessCodes = Object.keys(businessReasonMap);
                    const invalidBusinessCodes = (rejectReasons || []).filter((c) => !validBusinessCodes.includes(c));
                    if (invalidBusinessCodes.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason codes for ${fieldName}: ${invalidBusinessCodes.join(',')}`);
                    }

                    codesForStoreModel = rejectReasons || [];
                }

                businessRejectCommands.push({
                    command: `REJECT_${fieldName.toUpperCase()}`,
                    field: fieldName,
                    reasons: businessRejectionReasons,
                    customReason: customReason || null,
                    commandedAt: new Date(),
                    commandedByAdminId: adminId,
                    commandedBy: adminDbId,
                });

                updateData[`${fieldMapping}ReviewReasons`] = codesForStoreModel || [];
                updateData[`${fieldMapping}CustomReason`] = customReason || null;

                processedFieldDecisions[fieldName] = {
                    status,
                    reasons: businessRejectionReasons,
                    customReason: customReason || null,
                };
            } else if (status === 'EDIT_AND_APPROVE') {
                if (!EDITABLE_BUSINESS_FIELDS.includes(fieldName)) {
                    throw new BadRequestException(`EDIT_AND_APPROVE is not supported for field: ${fieldName}`);
                }
                if (!editedValue || !editedValue.trim()) {
                    throw new BadRequestException(`editedValue is required when using EDIT_AND_APPROVE for field: ${fieldName}`);
                }
                // Apply the admin-corrected value directly to the live field
                updateData[fieldName] = editedValue.trim();
                processedFieldDecisions[fieldName] = {
                    status: 'EDIT_AND_APPROVE',
                    editedValue: editedValue.trim(),
                    reasons: [],
                    customReason: null,
                };
            } else if (status === 'APPROVED') {
                processedFieldDecisions[fieldName] = {
                    status,
                    reasons: [],
                    customReason: null,
                };
            } else {
                // PENDING or unknown — not approved
                allApproved = false;
                processedFieldDecisions[fieldName] = {
                    status,
                    reasons: [],
                    customReason: customReason || null,
                };
            }
        }

        // Determine overall status
        let overallStatus: ReviewStatus;
        let detailsStatus: BusinessDetailsStatus;
        let reviewAction: ReviewAction;

        if (allApproved) {
            overallStatus = 'APPROVED';
            detailsStatus = 'APPROVED';
            reviewAction = 'APPROVED';
            updateData.status = 'APPROVED';
            updateData.approvedAt = new Date();
            updateData.rejectedAt = null;
        } else if (hasRejected) {
            // Simplified: any rejection = REJECTED (no PARTIALLY_REJECTED)
            overallStatus = 'REJECTED';
            detailsStatus = 'REJECTED';
            reviewAction = 'REJECTED';
            updateData.status = 'REJECTED';
            updateData.rejectedAt = new Date();
            updateData.approvedAt = null;

            // If there were rejection commands collected, remove any existing commands for those fields and append the new ones
            if (businessRejectCommands.length > 0) {
                const fieldsUpdated = businessRejectCommands.map((c) => c.field);
                const filteredExistingBusinessCommands = existingBusinessCommands.filter(
                    (c) => !(c && fieldsUpdated.includes((c as any).field)),
                );
                updateData.adminCommands = [...filteredExistingBusinessCommands, ...businessRejectCommands];
            }
        } else {
            // All pending - shouldn't happen but handle it
            overallStatus = 'REJECTED';
            detailsStatus = 'PENDING';
            reviewAction = 'REJECTED';
        }

        // Update business details and create review record
        const result = await this.prisma.$transaction(async (tx) => {
            const updatedDetails = await tx.businessDetails.update({
                where: { id: seller.businessDetails!.id },
                data: updateData,
            });

            const review = await tx.sellerReview.create({
                data: {
                    sellerId: seller.id,
                    adminId: adminDbId,
                    reviewType: 'BUSINESS_DETAILS' as ReviewType,
                    reviewAction,
                    fieldDecisions: processedFieldDecisions,
                    overallStatus,
                    adminNotes: notes || null,
                },
            });

            // Update seller registration status based on overall progress
            // Returns notification info to be sent AFTER transaction
            const notificationInfo = await this.updateRegistrationStatus(tx, seller.id);

            return { details: updatedDetails, review, notificationInfo };
        });

        // Send notifications AFTER transaction completes (outside transaction scope)
        if (result.notificationInfo?.shouldNotify) {
            await this.sendRegistrationNotification(
                result.notificationInfo.sellerId,
                result.notificationInfo.shouldNotify,
            );
        }

        this.logger.log(
            `Business details reviewed for seller ${seller.partnerId} by admin ${adminId}: ${overallStatus}`,
        );

        return {
            message: `Business details reviewed successfully`,
            overallStatus,
            businessDetails: {
                id: result.details.id,
                status: result.details.status,
            },
            reviewId: result.review.id,
        };
    }

    /**
     * Review bank details
     */
    async reviewBankDetails(
        sellerId: string,
        dto: ReviewBankDetailsDto,
        adminId: string,
        adminDbId: string,
    ) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { bankDetails: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (!seller.bankDetails) {
            throw new NotFoundException('Bank details not found for this seller');
        }

        const { fieldDecisions, notes } = dto;

        const updateData: any = {
            reviewedBy: adminId,
            reviewedAt: new Date(),
            reviewNotes: notes || null,
        };

        let hasRejected = false;
        let allApproved = true;

        // Prepare to collect adminCommands entries for rejections
        const existingBankCommands = Array.isArray(seller.bankDetails?.adminCommands)
            ? (seller.bankDetails!.adminCommands as any[])
            : [];
        const bankRejectCommands: any[] = [];

        // Keep processed decisions to persist into the review record (so reasons include labels and ids)
        const processedBankFieldDecisions: Record<string, any> = {};

        const EDITABLE_BANK_FIELDS = ['accountHolderName', 'accountNumber', 'bankName', 'branchName'];

        // EDIT_AND_APPROVE for bankName/branchName: bankId/branchId are master-data relations,
        // so the edited name is resolved (find-or-create) and applied inside the transaction.
        let editedBankName: string | null = null;
        let editedBranchName: string | null = null;

        for (const decision of fieldDecisions) {
            const { fieldName, status, rejectReasons, customReason, editedValue } = decision;

            const fieldMapping = this.getBankDetailsFieldMapping(fieldName);
            if (!fieldMapping) {
                throw new BadRequestException(`Invalid field name: ${fieldName}`);
            }

            // EDIT_AND_APPROVE is stored as APPROVED in DB
            updateData[`${fieldMapping}ReviewStatus`] = status === 'EDIT_AND_APPROVE' ? FieldReviewStatus.APPROVED : status;
            updateData[`${fieldMapping}ReviewReasons`] = rejectReasons || [];
            updateData[`${fieldMapping}CustomReason`] = customReason || null;

            if (status === 'REJECTED') {
                hasRejected = true;
                allApproved = false;

                // Support reasonIds first, then fallback to legacy rejectReasons (codes)
                let bankRejectionReasons: Array<{ id?: string; code?: string | null; label: string }> = [];
                let codesForStoreModel: string[] = [];

                if (decision.reasonIds && decision.reasonIds.length) {
                    const rowsById = await this.rejectionReasonsService.findByIds(decision.reasonIds);
                    const missingIds = decision.reasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason ids for ${fieldName}: ${missingIds.join(',')}`);
                    }

                    // Ensure rows belong to BANK_DETAILS and correct field
                    const invalidRows = rowsById.filter((r) => r.section !== 'BANK_DETAILS' || r.fieldName !== fieldName);
                    if (invalidRows.length > 0) {
                        throw new BadRequestException(`One or more selected rejection reasons are not valid for ${fieldName}`);
                    }

                    bankRejectionReasons = rowsById.map((r) => ({ id: r.id, code: r.code || null, label: r.label }));
                    codesForStoreModel = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else {
                    // Load active reasons for this bank field
                    const bankReasonResponse = await this.rejectionReasonsService.list('BANK_DETAILS', fieldName);
                    const bankReasonRows = bankReasonResponse.BANK_DETAILS?.[fieldName] || [];
                    const bankReasonMap = bankReasonRows.reduce((m, r) => ({ ...m, [r.code as any]: r.label }), {} as Record<string, string>);

                    // Append a rejection summary for this field (include labeled reasons)
                    bankRejectionReasons = (rejectReasons || []).map((code) => ({
                        code,
                        label: bankReasonMap[code] || code,
                    }));

                    // Validate selected codes exist in DB (active)
                    const validBankCodes = Object.keys(bankReasonMap);
                    const invalidBankCodes = (rejectReasons || []).filter((c) => !validBankCodes.includes(c));
                    if (invalidBankCodes.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason codes for ${fieldName}: ${invalidBankCodes.join(',')}`);
                    }

                    codesForStoreModel = rejectReasons || [];
                }

                bankRejectCommands.push({
                    command: `REJECT_${fieldName.toUpperCase()}`,
                    field: fieldName,
                    reasons: bankRejectionReasons,
                    customReason: customReason || null,
                    commandedAt: new Date(),
                    commandedByAdminId: adminId,
                    commandedBy: adminDbId,
                });

                updateData[`${fieldMapping}ReviewReasons`] = codesForStoreModel || [];
                updateData[`${fieldMapping}CustomReason`] = customReason || null;

                processedBankFieldDecisions[fieldName] = {
                    status,
                    reasons: bankRejectionReasons,
                    customReason: customReason || null,
                };
            } else if (status === 'EDIT_AND_APPROVE') {
                if (!EDITABLE_BANK_FIELDS.includes(fieldName)) {
                    throw new BadRequestException(`EDIT_AND_APPROVE is not supported for field: ${fieldName}`);
                }
                if (!editedValue || !editedValue.trim()) {
                    throw new BadRequestException(`editedValue is required when using EDIT_AND_APPROVE for field: ${fieldName}`);
                }
                if (fieldName === 'bankName') {
                    editedBankName = editedValue.trim();
                } else if (fieldName === 'branchName') {
                    editedBranchName = editedValue.trim();
                } else {
                    // Apply the admin-corrected value directly to the live field
                    updateData[fieldName] = editedValue.trim();
                }
                processedBankFieldDecisions[fieldName] = {
                    status: 'EDIT_AND_APPROVE',
                    editedValue: editedValue.trim(),
                    reasons: [],
                    customReason: null,
                };
            } else if (status === 'APPROVED') {
                processedBankFieldDecisions[fieldName] = {
                    status,
                    reasons: [],
                    customReason: null,
                };
            } else {
                // PENDING or unknown — not approved
                allApproved = false;
                processedBankFieldDecisions[fieldName] = {
                    status,
                    reasons: [],
                    customReason: customReason || null,
                };
            }
        }

        let overallStatus: ReviewStatus;
        let detailsStatus: BankDetailsStatus;
        let reviewAction: ReviewAction;

        if (allApproved) {
            overallStatus = 'APPROVED';
            detailsStatus = 'APPROVED';
            reviewAction = 'APPROVED';
            updateData.status = 'APPROVED';
            updateData.approvedAt = new Date();
            updateData.rejectedAt = null;
        } else if (hasRejected) {
            // Simplified: any rejection = REJECTED (no PARTIALLY_REJECTED)
            overallStatus = 'REJECTED';
            detailsStatus = 'REJECTED';
            reviewAction = 'REJECTED';
            updateData.status = 'REJECTED';
            updateData.rejectedAt = new Date();
            updateData.approvedAt = null;

            // If there were rejection commands collected, remove any existing commands for those fields and append the new ones
            if (bankRejectCommands.length > 0) {
                const fieldsUpdated = bankRejectCommands.map((c) => c.field);
                const filteredExistingBankCommands = existingBankCommands.filter(
                    (c) => !(c && fieldsUpdated.includes((c as any).field)),
                );
                updateData.adminCommands = [...filteredExistingBankCommands, ...bankRejectCommands];
            }
        } else {
            overallStatus = 'REJECTED';
            detailsStatus = 'PENDING';
            reviewAction = 'REJECTED';
        }

        const result = await this.prisma.$transaction(async (tx) => {
            // EDIT_AND_APPROVE for bankName/branchName: resolve (find-or-create) the master-data
            // Bank/Branch matching the edited name and connect the BankDetails relation to it.
            if (editedBankName || editedBranchName) {
                let resolvedBankId: string | null = null;

                if (editedBankName) {
                    resolvedBankId = await this.resolveBankIdByName(tx, editedBankName);
                    updateData.bank = { connect: { id: resolvedBankId } };
                }

                if (editedBranchName) {
                    // Attach the edited branch to the edited bank (if any), else the current bank.
                    const bankIdForBranch = resolvedBankId || seller.bankDetails!.bankId;
                    if (!bankIdForBranch) {
                        throw new BadRequestException('Cannot resolve a bank for the edited branch name');
                    }
                    const resolvedBranchId = await this.resolveBranchIdByName(tx, bankIdForBranch, editedBranchName);
                    updateData.branch = { connect: { id: resolvedBranchId } };
                }
            }

            const updatedDetails = await tx.bankDetails.update({
                where: { id: seller.bankDetails!.id },
                data: updateData,
            });

            const review = await tx.sellerReview.create({
                data: {
                    sellerId: seller.id,
                    adminId: adminDbId,
                    reviewType: 'BANK_DETAILS' as ReviewType,
                    reviewAction,
                    fieldDecisions: processedBankFieldDecisions,
                    overallStatus,
                    adminNotes: notes || null,
                },
            });

            // Update seller registration status based on overall progress
            // Returns notification info to be sent AFTER transaction
            const notificationInfo = await this.updateRegistrationStatus(tx, seller.id);

            return { details: updatedDetails, review, notificationInfo };
        });

        // Send notifications AFTER transaction completes (outside transaction scope)
        if (result.notificationInfo?.shouldNotify) {
            await this.sendRegistrationNotification(
                result.notificationInfo.sellerId,
                result.notificationInfo.shouldNotify,
            );
        }

        this.logger.log(
            `Bank details reviewed for seller ${seller.partnerId} by admin ${adminId}: ${overallStatus}`,
        );

        return {
            message: `Bank details reviewed successfully`,
            overallStatus,
            bankDetails: {
                id: result.details.id,
                status: result.details.status,
            },
            reviewId: result.review.id,
        };
    }

    /**
     * Find an existing Bank by name (case-insensitive) or create a new one with a unique code.
     * Returns the bank id. Used for EDIT_AND_APPROVE of the bank name.
     */
    private async resolveBankIdByName(tx: Prisma.TransactionClient, name: string): Promise<string> {
        const existing = await tx.bank.findFirst({
            where: { name: { equals: name, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing) return existing.id;

        const created = await tx.bank.create({
            data: {
                name,
                bankCode: await this.generateUniqueBankCode(tx),
            },
            select: { id: true },
        });
        return created.id;
    }

    /**
     * Find an existing Branch by name under the given bank, or create a new one with a unique
     * (per-bank) branch code. Returns the branch id. Used for EDIT_AND_APPROVE of the branch name.
     */
    private async resolveBranchIdByName(tx: Prisma.TransactionClient, bankId: string, name: string): Promise<string> {
        const existing = await tx.branch.findFirst({
            where: {
                bankId,
                name: { equals: name, mode: 'insensitive' },
            },
            select: { id: true },
        });
        if (existing) return existing.id;

        const created = await tx.branch.create({
            data: {
                bankId,
                name,
                branchCode: await this.generateUniqueBranchCode(tx, bankId),
            },
            select: { id: true },
        });
        return created.id;
    }

    /**
     * Generate a unique bankCode for a newly created ad-hoc Bank.
     */
    private async generateUniqueBankCode(tx: Prisma.TransactionClient): Promise<string> {
        for (let i = 0; i < 20; i++) {
            const code = `9${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 10)}`;
            const exists = await tx.bank.findUnique({ where: { bankCode: code }, select: { id: true } });
            if (!exists) return code;
        }
        throw new BadRequestException('Unable to generate a unique bank code');
    }

    /**
     * Generate a unique branchCode for a newly created ad-hoc Branch (unique within its bank).
     */
    private async generateUniqueBranchCode(tx: Prisma.TransactionClient, bankId: string): Promise<string> {
        for (let i = 0; i < 20; i++) {
            const code = `E${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}`;
            const exists = await tx.branch.findFirst({
                where: { bankId, branchCode: code },
                select: { id: true },
            });
            if (!exists) return code;
        }
        throw new BadRequestException('Unable to generate a unique branch code');
    }

    /**
     * Get status summary for a seller
     */
    async getSellerStatusSummary(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: { select: { status: true } },
                businessDetails: { select: { status: true } },
                bankDetails: { select: { status: true } },
                addressDetails: { select: { status: true } },
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        return {
            registrationStatus: seller.registrationStatus,
            isRegistrationComplete: seller.isRegistrationComplete,
            steps: {
                store: seller.store?.status || 'NOT_STARTED',
                businessDetails: seller.businessDetails?.status || 'NOT_STARTED',
                bankDetails: seller.bankDetails?.status || 'NOT_STARTED',
                addressDetails: seller.addressDetails?.status || 'NOT_STARTED',
            },
        };
    }

    /**
     * Get predefined rejection reasons for each field type
     */
    async getRejectionReasons() {
        // Fetch active reasons grouped by section/field and return in the same shape the frontend expects
        const grouped = await this.rejectionReasonsService.list();

        return {
            store: grouped.STORE || {},
            businessDetails: grouped.BUSINESS_DETAILS || {},
            bankDetails: grouped.BANK_DETAILS || {},
            addressDetails: grouped.ADDRESS_DETAILS || {},
        };
    }

    /**
     * Review address details for initial registration only.
     * POST /admin/sellers/:sellerId/review/address-details
     * Post-registration updates are handled by SellerAccountChangesService.reviewAddressDetailsUpdate
     */
    async reviewAddressDetails(
        sellerId: string,
        dto: ReviewAddressDetailsDto,
        adminExternalId: string,
        adminDbId: string,
    ) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { addressDetails: true },
        });

        if (!seller) throw new NotFoundException('Seller not found');
        if (!seller.addressDetails) throw new NotFoundException('Address details not found for this seller');

        const addr = seller.addressDetails as any;

        if (addr.status !== 'PENDING' && addr.status !== 'RESUBMITTED' && addr.status !== 'REJECTED') {
            throw new BadRequestException('No pending registration address review found for this seller');
        }

        // Field-level decisions path — supports EDIT_AND_APPROVE for address line 1 / line 2
        if (dto.fieldDecisions && dto.fieldDecisions.length > 0) {
            return this.reviewAddressDetailsByField(
                seller,
                dto,
                adminExternalId,
                adminDbId,
            );
        }

        const now = new Date();
        const reviewAction: ReviewAction = dto.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
        let status: AddressDetailsStatus;
        let updateData: any;

        if (dto.action === 'APPROVE') {
            status = AddressDetailsStatus.APPROVED;
            updateData = {
                addressReviewStatus:   'APPROVED',
                addressRejectReasonId: null,
                addressCustomReason:   null,
                adminCommands:         null,
                status:                AddressDetailsStatus.APPROVED,
                approvedAt:            now,
                rejectedAt:            null,
            };
        } else {
            // Load rejection reason label if provided
            let reasonEntry: { id: string; code: string; label: string } | null = null;
            if (dto.addressRejectReasonId) {
                const reason = await this.prisma.rejectionReason.findUnique({
                    where: { id: dto.addressRejectReasonId },
                    select: { id: true, code: true, label: true, section: true },
                });
                if (!reason || reason.section !== 'ADDRESS_DETAILS') {
                    throw new BadRequestException('Invalid rejection reason');
                }
                reasonEntry = { id: reason.id, code: reason.code!, label: reason.label };
            }

            // Build adminCommands entry — same structure as store/business/bank
            const addressRejectEntry = {
                command: 'REJECT_ADDRESSDETAILS',
                field: 'addressDetails',
                reasons: reasonEntry ? [reasonEntry] : [],
                customReason: dto.addressCustomReason || null,
                commandedAt: now,
                commandedByAdminId: adminExternalId,
                commandedBy: adminDbId,
            };

            status = AddressDetailsStatus.REJECTED;
            updateData = {
                addressReviewStatus:   'REJECTED',
                addressRejectReasonId: dto.addressRejectReasonId || null,
                addressCustomReason:   dto.addressCustomReason || null,
                adminCommands:         [addressRejectEntry],
                status:                AddressDetailsStatus.REJECTED,
                rejectedAt:            now,
                approvedAt:            null,
            };
        }

        const result = await this.prisma.$transaction(async (tx) => {
            const updatedAddressDetails = await tx.sellerAddressDetails.update({
                where: { sellerId },
                data: updateData,
            });

            await tx.sellerReview.create({
                data: {
                    sellerId: seller.id,
                    adminId: adminDbId,
                    reviewType: 'ADDRESS_DETAILS' as ReviewType,
                    reviewAction,
                    fieldDecisions: {
                        action: dto.action,
                        reasonId: dto.addressRejectReasonId,
                        customReason: dto.addressCustomReason,
                    },
                    overallStatus: reviewAction,
                    adminNotes: null,
                },
            });

            const notificationInfo = await this.updateRegistrationStatus(tx, seller.id);
            return { addressDetails: updatedAddressDetails, notificationInfo };
        });

        if (result.notificationInfo?.shouldNotify) {
            await this.sendRegistrationNotification(
                result.notificationInfo.sellerId,
                result.notificationInfo.shouldNotify,
            );
        }

        this.logger.log(`Address details reviewed for seller ${seller.partnerId} by admin ${adminExternalId}: ${reviewAction}`);

        return {
            message: `Address details ${reviewAction.toLowerCase()}`,
            status,
            reviewAction,
        };
    }

    /**
     * Field-level review of address details (initial registration).
     * Supports EDIT_AND_APPROVE for address line 1 / line 2 on business,
     * warehouse and return addresses. Any REJECTED field rejects the whole
     * section (consistent with the removed PARTIALLY_REJECTED state).
     */
    private async reviewAddressDetailsByField(
        seller: any,
        dto: ReviewAddressDetailsDto,
        adminExternalId: string,
        adminDbId: string,
    ) {
        const now = new Date();

        // Plain-text address columns where an admin-supplied value can be applied directly.
        // EDIT_AND_APPROVE is only allowed for these (address line 1/2, contact name/number).
        const EDITABLE_TEXT_FIELDS: Record<string, string> = {
            businessContactName: 'businessContactName',
            businessContactNumber: 'businessContactNumber',
            businessAddressLine1: 'businessAddressLine1',
            businessAddressLine2: 'businessAddressLine2',
            warehouseContactName: 'warehouseContactName',
            warehouseContactNumber: 'warehouseContactNumber',
            warehouseAddressLine1: 'warehouseAddressLine1',
            warehouseAddressLine2: 'warehouseAddressLine2',
            returnContactName: 'returnContactName',
            returnContactNumber: 'returnContactNumber',
            returnAddressLine1: 'returnAddressLine1',
            returnAddressLine2: 'returnAddressLine2',
        };

        const updateData: any = {};
        const rejectCommands: any[] = [];
        const processedDecisions: any[] = [];
        let hasRejected = false;
        let allApproved = true;

        for (const decision of dto.fieldDecisions!) {
            const { fieldName, status, rejectReasons, reasonIds, customReason, editedValue } = decision;

            if (status === 'REJECTED') {
                hasRejected = true;
                allApproved = false;

                // Legacy rejectReasons are codes (string[]); reasonIds resolve to labeled rows.
                let rejectionReasons: Array<{ id?: string; code?: string | null; label: string }> =
                    (rejectReasons || []).map((code) => ({ code, label: code }));
                if (reasonIds && reasonIds.length) {
                    const rows = await this.rejectionReasonsService.findByIds(reasonIds);
                    rejectionReasons = rows.map((r) => ({ id: r.id, code: r.code, label: r.label }));
                }

                rejectCommands.push({
                    command: `REJECT_${fieldName.toUpperCase()}`,
                    field: fieldName,
                    reasons: rejectionReasons,
                    customReason: customReason || null,
                    commandedAt: now,
                    commandedByAdminId: adminExternalId,
                    commandedBy: adminDbId,
                });
                processedDecisions.push({
                    fieldName, status, reasons: rejectionReasons, customReason: customReason || null,
                });
            } else if (status === 'EDIT_AND_APPROVE') {
                if (!editedValue || !editedValue.trim()) {
                    throw new BadRequestException(`editedValue is required when using EDIT_AND_APPROVE for field: ${fieldName}`);
                }
                if (!EDITABLE_TEXT_FIELDS[fieldName]) {
                    throw new BadRequestException(`EDIT_AND_APPROVE is not supported for field: ${fieldName}`);
                }
                // Apply the admin-corrected value directly to the live address column
                updateData[fieldName] = editedValue.trim();
                processedDecisions.push({
                    fieldName, status: 'EDIT_AND_APPROVE', editedValue: editedValue.trim(), reasons: [], customReason: null,
                });
            } else if (status === 'APPROVED') {
                processedDecisions.push({ fieldName, status, reasons: [], customReason: null });
            } else {
                // PENDING or unknown — not approved
                allApproved = false;
                processedDecisions.push({ fieldName, status, reasons: [], customReason: customReason || null });
            }
        }

        let reviewAction: ReviewAction;
        let status: AddressDetailsStatus;

        if (allApproved) {
            reviewAction = 'APPROVED';
            status = AddressDetailsStatus.APPROVED;
            updateData.addressReviewStatus = 'APPROVED';
            updateData.addressRejectReasonId = null;
            updateData.addressCustomReason = null;
            updateData.adminCommands = null;
            updateData.status = AddressDetailsStatus.APPROVED;
            updateData.approvedAt = now;
            updateData.rejectedAt = null;
        } else {
            reviewAction = 'REJECTED';
            status = AddressDetailsStatus.REJECTED;
            updateData.addressReviewStatus = 'REJECTED';
            updateData.adminCommands = rejectCommands;
            updateData.status = AddressDetailsStatus.REJECTED;
            updateData.rejectedAt = now;
            updateData.approvedAt = null;
        }

        const result = await this.prisma.$transaction(async (tx) => {
            const updatedAddressDetails = await tx.sellerAddressDetails.update({
                where: { sellerId: seller.id },
                data: updateData,
            });

            await tx.sellerReview.create({
                data: {
                    sellerId: seller.id,
                    adminId: adminDbId,
                    reviewType: 'ADDRESS_DETAILS' as ReviewType,
                    reviewAction,
                    fieldDecisions: processedDecisions,
                    overallStatus: reviewAction,
                    adminNotes: dto.notes || null,
                },
            });

            const notificationInfo = await this.updateRegistrationStatus(tx, seller.id);
            return { addressDetails: updatedAddressDetails, notificationInfo };
        });

        if (result.notificationInfo?.shouldNotify) {
            await this.sendRegistrationNotification(
                result.notificationInfo.sellerId,
                result.notificationInfo.shouldNotify,
            );
        }

        this.logger.log(`Address details reviewed by field for seller ${seller.partnerId} by admin ${adminExternalId}: ${reviewAction}`);

        return {
            message: `Address details ${reviewAction.toLowerCase()}`,
            status,
            reviewAction,
        };
    }

    // ============================================
    // PRIVATE HELPER METHODS
    // ============================================




    /**
     * Map field names to database column prefixes for business details
     */
    private getBusinessDetailsFieldMapping(fieldName: string): string | null {
        const mapping: Record<string, string> = {
            // LOCAL_SELLER fields
            sellerFullName: 'sellerFullName',
            sellerNicNumber: 'sellerNicNumber',
            sellerPassportNumber: 'sellerPassportNumber',
            sellerNicFront: 'sellerNicFront',
            sellerNicBack: 'sellerNicBack',
            sellerPassport: 'sellerPassport',
            // COMPANY fields
            legalName: 'legalName',
            legalForm: 'legalForm',
            businessRegistrationNumber: 'businessRegNumber',
            businessRegistrationCert: 'businessRegCert',
            picFullName: 'picFullName',
            picNicNumber: 'picNicNumber',
            picPassportNumber: 'picPassportNumber',
            picNicFront: 'picNicFront',
            picNicBack: 'picNicBack',
            picPassport: 'picPassport',
        };
        return mapping[fieldName] || null;
    }

    /**
     * Map field names to database column prefixes for bank details
     */
    private getBankDetailsFieldMapping(fieldName: string): string | null {
        const mapping: Record<string, string> = {
            accountHolderName: 'accountHolderName',
            accountNumber: 'accountNumber',
            bankName: 'bankName',
            branchName: 'branchName',
            bankStatement: 'bankStatement',
        };
        return mapping[fieldName] || null;
    }

    /**
     * Update the overall registration status based on all component statuses
     * Also clears claim if final status is reached
     * Returns notification info (to be sent AFTER transaction completes)
     */
    private async updateRegistrationStatus(
        tx: any,
        sellerId: string,
    ): Promise<{ shouldNotify: 'APPROVED' | 'REJECTED' | null; sellerId: string }> {
        const seller = await tx.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: { select: { status: true } },
                businessDetails: { select: { status: true } },
                bankDetails: { select: { status: true } },
                addressDetails: { select: { status: true } },
            },
        });

        if (!seller) return { shouldNotify: null, sellerId };

        const storeStatus = seller.store?.status;
        const businessStatus = seller.businessDetails?.status;
        const bankStatus = seller.bankDetails?.status;
        const addressStatus = seller.addressDetails?.status;

        let registrationStatus: RegistrationStatus = 'INCOMPLETE';
        let isComplete = false;
        let shouldClearClaim = false;
        let shouldNotify: 'APPROVED' | 'REJECTED' | null = null;

        // Check if all components exist and have been submitted
        if (storeStatus && businessStatus && bankStatus && addressStatus) {
            const statuses = [storeStatus, businessStatus, bankStatus, addressStatus];

            // All approved
            if (statuses.every((s) => s === 'APPROVED')) {
                registrationStatus = 'APPROVED';
                isComplete = true;
                shouldClearClaim = true; // Clear claim when fully approved
                shouldNotify = 'APPROVED'; // Send approval email when ALL approved
            }
            // Any rejected - simplified, no PARTIALLY_REJECTED
            else if (statuses.some((s) => s === 'REJECTED')) {
                registrationStatus = 'REJECTED';
                shouldClearClaim = true; // Clear claim when rejected (seller needs to resubmit)

                // NEW LOGIC: Only send rejection email when ALL components have been REVIEWED
                // Check if all components have been reviewed (APPROVED or REJECTED, not PENDING/UNDER_REVIEW/RESUBMITTED)
                const reviewedStatuses = ['APPROVED', 'REJECTED'];
                const allComponentsReviewed = statuses.every((s) => reviewedStatuses.includes(s));

                if (allComponentsReviewed) {
                    shouldNotify = 'REJECTED'; // Send rejection email only when review is complete
                }
            }
            // Any resubmitted
            else if (statuses.some((s) => s === 'RESUBMITTED')) {
                registrationStatus = 'RESUBMITTED';
            }
            // Any under review
            else if (statuses.some((s) => s === 'UNDER_REVIEW')) {
                registrationStatus = 'UNDER_REVIEW';
            }
            // All pending
            else if (statuses.every((s) => s === 'PENDING' || s === 'APPROVED')) {
                registrationStatus = 'PENDING';
            }
        }

        // Update with optional claim clearing
        await tx.sellerAccount.update({
            where: { id: sellerId },
            data: {
                registrationStatus,
                isRegistrationComplete: isComplete,
                // Clear claim if review is complete
                ...(shouldClearClaim && {
                    claimedBy: null,
                    claimedByName: null,
                    claimedAt: null,
                }),
            },
        });

        // Return notification info - will be sent OUTSIDE the transaction
        return { shouldNotify, sellerId };
    }

    /**
     * Send registration status notification email and SMS
     * @param sellerId - Seller ID
     * @param status - 'APPROVED' or 'REJECTED'
     */
    private async sendRegistrationNotification(sellerId: string, status: 'APPROVED' | 'REJECTED') {
        try {
            const seller = await this.prisma.sellerAccount.findUnique({
                where: { id: sellerId },
                select: {
                    email: true,
                    mobile: true,
                },
            });

            if (!seller || !seller.email || !seller.mobile) {
                this.logger.warn(`Missing contact info for seller ${sellerId}`);
                return;
            }

            if (status === 'APPROVED') {
                // Send approval email and SMS
                await this.sellerEmailSenderService.sendApprovalEmail(seller.email);
                await this.sellerSmsService.sendSellerApprovalSms(seller.mobile);
                this.logger.log(`Approval notification sent to seller ${sellerId}`);
            } else if (status === 'REJECTED') {
                // Gather rejection reasons from reviews
                const rejectionDetails = await this.getRegistrationRejectionDetails(sellerId);

                // Send rejection email and SMS
                await this.sellerEmailSenderService.sendRejectionEmail(
                    seller.email,
                    rejectionDetails,
                );
                await this.sellerSmsService.sendSellerRejectionSms(seller.mobile);
                this.logger.log(`Rejection notification sent to seller ${sellerId}`);
            }
        } catch (error) {
            this.logger.error(`Failed to send notification for seller ${sellerId}:`, error.message);
            // Don't throw - notification failure shouldn't block the review
        }
    }

    /**
     * Get detailed rejection reasons for email notification
     * Extracts reason labels and custom reasons from rejection reviews
     * Only includes rejection details for sections that are currently in REJECTED status
     */
    private async getRegistrationRejectionDetails(
        sellerId: string,
    ): Promise<Record<string, string[]>> {
        // First, get the current status of each section
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: true,
                businessDetails: true,
                bankDetails: true,
                addressDetails: true,
            },
        });

        if (!seller) {
            this.logger.warn(`Seller ${sellerId} not found`);
            return { store: [], businessDetails: [], bankDetails: [], addressDetails: [] };
        }

        const currentStatuses = {
            store: seller.store?.status,
            businessDetails: seller.businessDetails?.status,
            bankDetails: seller.bankDetails?.status,
            addressDetails: seller.addressDetails?.status,
        };

        this.logger.debug(`Current section statuses: ${JSON.stringify(currentStatuses)}`);

        const rejectionDetails: Record<string, string[]> = {
            store: [],
            businessDetails: [],
            bankDetails: [],
            addressDetails: [],
        };

        // Only process rejection details for sections that are currently REJECTED
        const reviews = await this.prisma.sellerReview.findMany({
            where: { sellerId },
            orderBy: { createdAt: 'desc' },
        });

        this.logger.debug(`Found ${reviews.length} reviews for seller ${sellerId}`);

        // Process store rejection details only if store is currently REJECTED
        if (currentStatuses.store === 'REJECTED') {
            this.logger.debug(`Store is currently REJECTED, processing store rejection details`);

            // Find the most recent store rejection review
            for (const review of reviews) {
                if (review.reviewType === 'STORE' && review.fieldDecisions) {
                    const storeDecisions = review.fieldDecisions as Record<string, any>;

                    if (storeDecisions.storeName?.status === 'REJECTED') {
                        this.logger.debug(`Found store rejection in review: ${JSON.stringify(storeDecisions.storeName)}`);

                        // Add predefined reasons with labels
                        if (storeDecisions.storeName.reasons && Array.isArray(storeDecisions.storeName.reasons)) {
                            const reasons = storeDecisions.storeName.reasons as Array<{
                                label?: string;
                                code?: string;
                                id?: string;
                            }>;

                            reasons.forEach((r) => {
                                const reason = r.label || r.code;
                                if (reason && !rejectionDetails.store.includes(reason)) {
                                    rejectionDetails.store.push(reason);
                                }
                            });
                        }

                        // Add custom reason if present
                        if (storeDecisions.storeName.customReason) {
                            const customReason = storeDecisions.storeName.customReason;
                            if (!rejectionDetails.store.includes(customReason)) {
                                rejectionDetails.store.push(customReason);
                            }
                        }

                        // Break after processing the first (most recent) STORE rejection
                        break;
                    }
                }
            }

            // Also check Store model for reason codes (fallback if SellerReview has empty reasons)
            if (seller.store?.storeNameReviewReasons && Array.isArray(seller.store.storeNameReviewReasons)) {
                const codes = seller.store.storeNameReviewReasons as string[];
                this.logger.debug(`Found ${codes.length} reason codes in Store model`);

                // Fetch the labels for these codes
                const reasonResponse = await this.rejectionReasonsService.list('STORE', 'storeName');
                const reasonRows = reasonResponse.STORE?.storeName || [];
                const reasonMap = reasonRows.reduce((m, r) => ({ ...m, [r.code as any]: r.label }), {} as Record<string, string>);

                codes.forEach((code) => {
                    const label = reasonMap[code] || code;
                    if (!rejectionDetails.store.includes(label)) {
                        rejectionDetails.store.push(label);
                    }
                });
            }
        }

        // Process business details rejection only if business details is currently REJECTED
        if (currentStatuses.businessDetails === 'REJECTED') {
            this.logger.debug(`Business details is currently REJECTED, processing business rejection details`);

            // Find the most recent business details rejection review
            for (const review of reviews) {
                if (review.reviewType === 'BUSINESS_DETAILS' && review.fieldDecisions) {
                    const businessDecisions = review.fieldDecisions as Record<string, any>;
                    let foundRejection = false;

                    Object.values(businessDecisions).forEach((field: any) => {
                        if (field && field.status === 'REJECTED') {
                            foundRejection = true;

                            // Add predefined reasons with labels
                            if (field.reasons && Array.isArray(field.reasons)) {
                                const reasons = field.reasons as Array<{
                                    label?: string;
                                    code?: string;
                                    id?: string;
                                }>;
                                reasons.forEach((r) => {
                                    const reason = r.label || r.code;
                                    if (reason && !rejectionDetails.businessDetails.includes(reason)) {
                                        rejectionDetails.businessDetails.push(reason);
                                    }
                                });
                            }

                            // Add custom reason if present
                            if (field.customReason) {
                                const customReason = field.customReason;
                                if (!rejectionDetails.businessDetails.includes(customReason)) {
                                    rejectionDetails.businessDetails.push(customReason);
                                }
                            }
                        }
                    });

                    // Break after processing the first business details rejection review
                    if (foundRejection) break;
                }
            }
        }

        // Process bank details rejection only if bank details is currently REJECTED
        if (currentStatuses.bankDetails === 'REJECTED') {
            this.logger.debug(`Bank details is currently REJECTED, processing bank rejection details`);

            // Find the most recent bank details rejection review
            for (const review of reviews) {
                if (review.reviewType === 'BANK_DETAILS' && review.fieldDecisions) {
                    const bankDecisions = review.fieldDecisions as Record<string, any>;
                    let foundRejection = false;

                    Object.values(bankDecisions).forEach((field: any) => {
                        if (field && field.status === 'REJECTED') {
                            foundRejection = true;

                            // Add predefined reasons with labels
                            if (field.reasons && Array.isArray(field.reasons)) {
                                const reasons = field.reasons as Array<{
                                    label?: string;
                                    code?: string;
                                    id?: string;
                                }>;
                                reasons.forEach((r) => {
                                    const reason = r.label || r.code;
                                    if (reason && !rejectionDetails.bankDetails.includes(reason)) {
                                        rejectionDetails.bankDetails.push(reason);
                                    }
                                });
                            }

                            // Add custom reason if present
                            if (field.customReason) {
                                const customReason = field.customReason;
                                if (!rejectionDetails.bankDetails.includes(customReason)) {
                                    rejectionDetails.bankDetails.push(customReason);
                                }
                            }
                        }
                    });

                    // Break after processing the first bank details rejection review
                    if (foundRejection) break;
                }
            }
        }

        // Process address details rejection only if address details is currently REJECTED
        if (currentStatuses.addressDetails === 'REJECTED') {
            this.logger.debug(`Address details is currently REJECTED, processing address rejection details`);

            const addressDetails = seller.addressDetails as any;

            // Add rejection reason label from DB if reasonId is stored
            if (addressDetails?.addressRejectReasonId) {
                const reason = await this.prisma.rejectionReason.findUnique({
                    where: { id: addressDetails.addressRejectReasonId },
                    select: { label: true },
                });
                if (reason?.label && !rejectionDetails.addressDetails.includes(reason.label)) {
                    rejectionDetails.addressDetails.push(reason.label);
                }
            }

            // Add custom reason if present
            if (addressDetails?.addressCustomReason) {
                const customReason = addressDetails.addressCustomReason;
                if (!rejectionDetails.addressDetails.includes(customReason)) {
                    rejectionDetails.addressDetails.push(customReason);
                }
            }

            // Fallback: check SellerReview for ADDRESS_DETAILS rejection
            if (rejectionDetails.addressDetails.length === 0) {
                for (const review of reviews) {
                    if (review.reviewType === 'ADDRESS_DETAILS' && review.reviewAction === 'REJECTED') {
                        const decisions = review.fieldDecisions as Record<string, any>;
                        if (decisions?.customReason) {
                            rejectionDetails.addressDetails.push(decisions.customReason);
                        }
                        break;
                    }
                }
            }
        }

        this.logger.debug(`Final rejection details (only for currently rejected sections): ${JSON.stringify(rejectionDetails)}`);
        return rejectionDetails;
    }

    // Public helper to recalculate registration status (callable from other modules)
    async recalculateRegistrationStatus(sellerId: string) {
        this.logger.log(`Recalculating registration status for seller: ${sellerId}`);
        try {
            const notificationInfo = await this.updateRegistrationStatus(this.prisma, sellerId);

            // Send notifications if status changed to a final state
            if (notificationInfo?.shouldNotify) {
                await this.sendRegistrationNotification(
                    notificationInfo.sellerId,
                    notificationInfo.shouldNotify,
                );
            }

            this.logger.log(`Recalculation completed for seller: ${sellerId}`);
        } catch (err) {
            this.logger.error(`Recalculate failed for seller ${sellerId}: ${err.message}`);
            throw err;
        }
    }

    // ==================== CLAIM SYSTEM METHODS ====================

    /**
     * Claim a seller for review
     * Sets status to UNDER_REVIEW and locks to the admin
     */
    async claimSeller(sellerId: string, adminId: string, adminName: string) {
        // Check admin's current active claims
        const activeClaimsCount = await this.prisma.sellerAccount.count({
            where: {
                claimedBy: adminId,
                claimedAt: {
                    gte: new Date(Date.now() - CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000),
                },
            },
        });

        if (activeClaimsCount >= MAX_ACTIVE_CLAIMS) {
            throw new BadRequestException(
                `You have reached the maximum limit of ${MAX_ACTIVE_CLAIMS} active claims. Please complete or release some reviews first.`,
            );
        }

        // Get the seller
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                id: true,
                partnerId: true,
                registrationStatus: true,
                claimedBy: true,
                claimedByName: true,
                claimedAt: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        // Check if seller can be claimed
        const claimableStatuses: RegistrationStatus[] = ['PENDING', 'RESUBMITTED'];
        if (!claimableStatuses.includes(seller.registrationStatus)) {
            throw new BadRequestException(
                `Cannot claim seller with status: ${seller.registrationStatus}. Only PENDING or RESUBMITTED sellers can be claimed.`,
            );
        }

        // Check if already claimed by another admin (and claim is not expired)
        if (seller.claimedBy && seller.claimedAt) {
            const claimAge = Date.now() - seller.claimedAt.getTime();
            const claimExpired = claimAge > CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000;

            if (!claimExpired && seller.claimedBy !== adminId) {
                throw new ConflictException(
                    `This seller is already claimed by ${seller.claimedByName || 'another admin'}`,
                );
            }
        }

        // Claim the seller
        const updatedSeller = await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                registrationStatus: 'UNDER_REVIEW',
                claimedBy: adminId,
                claimedByName: adminName,
                claimedAt: new Date(),
            },
        });

        this.logger.log(
            `Seller ${seller.partnerId} claimed by admin ${adminName} (${adminId})`,
        );

        return {
            success: true,
            message: 'Seller claimed successfully for review',
            data: {
                sellerId: updatedSeller.id,
                claimedBy: updatedSeller.claimedBy,
                claimedByName: updatedSeller.claimedByName,
                claimedAt: updatedSeller.claimedAt,
            },
        };
    }

    /**
     * Release claim on a seller
     * Admin can release their own claim, or Super Admin can force release
     */
    async releaseClaim(
        sellerId: string,
        adminId: string,
        isSuperAdmin: boolean = false,
    ) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                id: true,
                partnerId: true,
                registrationStatus: true,
                claimedBy: true,
                claimedByName: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        if (!seller.claimedBy) {
            throw new BadRequestException('This seller is not claimed by anyone');
        }

        // Check permission to release
        if (seller.claimedBy !== adminId && !isSuperAdmin) {
            throw new ForbiddenException(
                `You can only release your own claims. This seller is claimed by ${seller.claimedByName || 'another admin'}`,
            );
        }

        // Release the claim - revert to PENDING status
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                registrationStatus: 'PENDING',
                claimedBy: null,
                claimedByName: null,
                claimedAt: null,
            },
        });

        this.logger.log(
            `Claim on seller ${seller.partnerId} released by admin ${adminId}${isSuperAdmin ? ' (Super Admin override)' : ''}`,
        );

        return {
            success: true,
            message: 'Claim released successfully',
        };
    }

    /**
     * Reassign a seller to another admin (Super Admin only)
     */
    async reassignSeller(
        sellerId: string,
        dto: ReassignSellerDto,
        superAdminId: string,
    ) {
        const { targetAdminId, reason } = dto;

        // Get seller
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                id: true,
                partnerId: true,
                claimedBy: true,
                claimedByName: true,
                registrationStatus: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        // Get target admin
        const targetAdmin = await this.prisma.adminUser.findUnique({
            where: { id: targetAdminId },
            select: {
                id: true,
                adminId: true,
                fullName: true,
                isActive: true,
            },
        });

        if (!targetAdmin) {
            throw new NotFoundException('Target admin not found');
        }

        if (!targetAdmin.isActive) {
            throw new BadRequestException('Target admin is not active');
        }

        // Check target admin's claim count
        const targetClaimsCount = await this.prisma.sellerAccount.count({
            where: {
                claimedBy: targetAdminId,
                claimedAt: {
                    gte: new Date(Date.now() - CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000),
                },
            },
        });

        if (targetClaimsCount >= MAX_ACTIVE_CLAIMS) {
            throw new BadRequestException(
                `Target admin has reached the maximum limit of ${MAX_ACTIVE_CLAIMS} active claims`,
            );
        }

        const previousClaimedBy = seller.claimedByName || seller.claimedBy || 'None';

        // Reassign the seller
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                registrationStatus: 'UNDER_REVIEW',
                claimedBy: targetAdminId,
                claimedByName: targetAdmin.fullName,
                claimedAt: new Date(),
            },
        });

        this.logger.log(
            `Seller ${seller.partnerId} reassigned from ${previousClaimedBy} to ${targetAdmin.fullName} by Super Admin ${superAdminId}. Reason: ${reason || 'Not specified'}`,
        );

        return {
            success: true,
            message: `Seller reassigned to ${targetAdmin.fullName}`,
            data: {
                sellerId: seller.id,
                previousClaimedBy,
                newClaimedBy: targetAdmin.fullName,
                reassignedAt: new Date(),
            },
        };
    }

    /**
     * Get admin's active claims
     */
    async getAdminClaims(adminId: string) {
        const claims = await this.prisma.sellerAccount.findMany({
            where: {
                claimedBy: adminId,
            },
            select: {
                id: true,
                partnerId: true,
                email: true,
                registrationStatus: true,
                claimedAt: true,
                store: {
                    select: {
                        storeName: true,
                        status: true,
                    },
                },
                businessDetails: {
                    select: {
                        sellerFullName: true,
                        legalName: true,
                        businessType: true,
                        status: true,
                    },
                },
            },
            orderBy: { claimedAt: 'desc' },
        });

        return {
            totalClaims: claims.length,
            maxClaims: MAX_ACTIVE_CLAIMS,
            claims: claims.map((claim) => ({
                sellerId: claim.id,
                partnerId: claim.partnerId,
                email: claim.email,
                sellerName:
                    claim.businessDetails?.businessType === 'COMPANY'
                        ? claim.businessDetails?.legalName
                        : claim.businessDetails?.sellerFullName,
                storeName: claim.store?.storeName,
                storeStatus: claim.store?.status,
                businessDetailsStatus: claim.businessDetails?.status,
                registrationStatus: claim.registrationStatus,
                claimedAt: claim.claimedAt,
                claimAgeHours: claim.claimedAt
                    ? Math.round((Date.now() - claim.claimedAt.getTime()) / (60 * 60 * 1000))
                    : 0,
                willExpireAt: claim.claimedAt
                    ? new Date(claim.claimedAt.getTime() + CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000)
                    : null,
            })),
        };
    }

    /**
     * Release all expired claims (called periodically)
     */
    async releaseExpiredClaims() {
        const expiredTime = new Date(Date.now() - CLAIM_TIMEOUT_HOURS * 60 * 60 * 1000);

        const result = await this.prisma.sellerAccount.updateMany({
            where: {
                claimedAt: { lt: expiredTime },
                claimedBy: { not: null },
                registrationStatus: 'UNDER_REVIEW',
            },
            data: {
                claimedBy: null,
                claimedByName: null,
                claimedAt: null,
                registrationStatus: 'PENDING',
            },
        });

        if (result.count > 0) {
            this.logger.log(`Released ${result.count} expired claims`);
        }

        return { releasedCount: result.count };
    }

    /**
     * Clear claim after review is completed (approve/reject)
     * Called internally after successful review
     */
    private async clearClaimAfterReview(sellerId: string) {
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                claimedBy: null,
                claimedByName: null,
                claimedAt: null,
            },
        });
    }

    /**
     * Reset seller details to post-signup state for testing purposes
     * Resets all review statuses, clears admin data, and optionally clears submitted details
     * @param sellerId - Seller ID to reset
     * @param adminId - Admin ID performing the reset (for logging)
     * @param adminDbId - Admin database ID (for logging)
     * @param clearSubmittedData - Whether to clear all submitted data (default: true)
     */
    async resetSellerToSignupState(sellerId: string, adminId: string, adminDbId: string, clearSubmittedData: boolean = true) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: {
                store: {
                    include: {
                        storeCategories: true,
                    },
                },
                businessDetails: true,
                bankDetails: true,
                addressDetails: true,
                reviews: true,
            },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        try {
            await this.prisma.$transaction(async (tx) => {
                // Reset seller account to post-signup state
                await tx.sellerAccount.update({
                    where: { id: sellerId },
                    data: {
                        registrationStatus: 'INCOMPLETE',
                        isRegistrationComplete: false,
                        claimedBy: null,
                        claimedByName: null,
                        claimedAt: null,
                        lastReminderSentAt: null,
                    },
                });

                // Reset store details if exists
                if (seller.store) {
                    // Delete store categories first (junction table)
                    await tx.storeCategory.deleteMany({
                        where: { storeId: seller.store.id },
                    });

                    const storeUpdateData: any = {
                        status: 'ACTIVE',
                        // Clear all review data
                        storeNameReviewStatus: null,
                        storeNameReviewReasons: [],
                        storeNameCustomReason: null,
                        storeNameEditedValue: null,
                        adminCommands: null,
                        reviewedBy: null,
                        reviewedAt: null,
                        reviewNotes: null,
                        // Clear timestamps
                        submittedAt: null,
                        approvedAt: null,
                        rejectedAt: null,
                        resubmittedAt: null,
                    };

                    // Clear submitted data if requested
                    if (clearSubmittedData) {
                        storeUpdateData.storeName = null;
                        storeUpdateData.storeNameLower = null;
                        storeUpdateData.description = null;
                        storeUpdateData.categoryIds = [];
                        storeUpdateData.logo = null;
                        storeUpdateData.banner = null;
                        storeUpdateData.url = null;
                        storeUpdateData.isHolidayMode = false;
                        storeUpdateData.holidayModeStartDate = null;
                        storeUpdateData.holidayModeEndDate = null;
                    }

                    await tx.store.update({
                        where: { id: seller.store.id },
                        data: storeUpdateData,
                    });
                }

                // Reset business details if exists
                if (seller.businessDetails) {
                    const businessUpdateData: any = {
                        status: 'DISABLED',
                        // Clear all field review statuses
                        sellerFullNameReviewStatus: null,
                        sellerFullNameReviewReasons: [],
                        sellerFullNameCustomReason: null,
                        sellerNicNumberReviewStatus: null,
                        sellerNicNumberReviewReasons: [],
                        sellerNicNumberCustomReason: null,
                        sellerPassportNumberReviewStatus: null,
                        sellerPassportNumberReviewReasons: [],
                        sellerPassportNumberCustomReason: null,
                        sellerNicFrontReviewStatus: null,
                        sellerNicFrontReviewReasons: [],
                        sellerNicFrontCustomReason: null,
                        sellerNicBackReviewStatus: null,
                        sellerNicBackReviewReasons: [],
                        sellerNicBackCustomReason: null,
                        sellerPassportReviewStatus: null,
                        sellerPassportReviewReasons: [],
                        sellerPassportCustomReason: null,
                        // Company fields
                        legalNameReviewStatus: null,
                        legalNameReviewReasons: [],
                        legalNameCustomReason: null,
                        legalFormReviewStatus: null,
                        legalFormReviewReasons: [],
                        legalFormCustomReason: null,
                        businessRegNumberReviewStatus: null,
                        businessRegNumberReviewReasons: [],
                        businessRegNumberCustomReason: null,
                        businessRegCertReviewStatus: null,
                        businessRegCertReviewReasons: [],
                        businessRegCertCustomReason: null,
                        picFullNameReviewStatus: null,
                        picFullNameReviewReasons: [],
                        picFullNameCustomReason: null,
                        picNicNumberReviewStatus: null,
                        picNicNumberReviewReasons: [],
                        picNicNumberCustomReason: null,
                        picPassportNumberReviewStatus: null,
                        picPassportNumberReviewReasons: [],
                        picPassportNumberCustomReason: null,
                        picNicFrontReviewStatus: null,
                        picNicFrontReviewReasons: [],
                        picNicFrontCustomReason: null,
                        picNicBackReviewStatus: null,
                        picNicBackReviewReasons: [],
                        picNicBackCustomReason: null,
                        picPassportReviewStatus: null,
                        picPassportReviewReasons: [],
                        picPassportCustomReason: null,
                        // Clear admin data
                        adminCommands: null,
                        reviewedBy: null,
                        reviewedAt: null,
                        reviewNotes: null,
                        // Clear timestamps
                        submittedAt: null,
                        approvedAt: null,
                        rejectedAt: null,
                        resubmittedAt: null,
                    };

                    // Clear submitted data if requested
                    if (clearSubmittedData) {
                        // Clear business type and all related fields
                        businessUpdateData.businessType = null;
                        
                        // LOCAL_SELLER fields
                        businessUpdateData.sellerFullName = null;
                        businessUpdateData.sellerIdType = null;
                        businessUpdateData.sellerNicNumber = null;
                        businessUpdateData.sellerPassportNumber = null;
                        businessUpdateData.sellerNicFrontUrl = null;
                        businessUpdateData.sellerNicBackUrl = null;
                        businessUpdateData.sellerPassportUrl = null;
                        businessUpdateData.sellerWhatsappNumber = null;
                        businessUpdateData.sellerWhatsappVerified = false;
                        
                        // COMPANY fields
                        businessUpdateData.legalName = null;
                        businessUpdateData.legalForm = null;
                        businessUpdateData.businessRegistrationNumber = null;
                        businessUpdateData.businessRegistrationCertUrl = null;
                        businessUpdateData.picFullName = null;
                        businessUpdateData.picIdType = null;
                        businessUpdateData.picNicNumber = null;
                        businessUpdateData.picPassportNumber = null;
                        businessUpdateData.picNicFrontUrl = null;
                        businessUpdateData.picNicBackUrl = null;
                        businessUpdateData.picPassportUrl = null;
                        businessUpdateData.businessWhatsappNumber = null;
                        businessUpdateData.businessWhatsappVerified = false;
                    }

                    await tx.businessDetails.update({
                        where: { id: seller.businessDetails.id },
                        data: businessUpdateData,
                    });
                }

                // Reset bank details if exists
                if (seller.bankDetails) {
                    const bankUpdateData: any = {
                        status: 'DISABLED',
                        // Clear all field review statuses
                        accountHolderNameReviewStatus: null,
                        accountHolderNameReviewReasons: [],
                        accountHolderNameCustomReason: null,
                        accountNumberReviewStatus: null,
                        accountNumberReviewReasons: [],
                        accountNumberCustomReason: null,
                        bankNameReviewStatus: null,
                        bankNameReviewReasons: [],
                        bankNameCustomReason: null,
                        branchNameReviewStatus: null,
                        branchNameReviewReasons: [],
                        branchNameCustomReason: null,
                        bankStatementReviewStatus: null,
                        bankStatementReviewReasons: [],
                        bankStatementCustomReason: null,
                        // Clear admin data
                        adminCommands: null,
                        reviewedBy: null,
                        reviewedAt: null,
                        reviewNotes: null,
                        // Clear timestamps
                        submittedAt: null,
                        approvedAt: null,
                        rejectedAt: null,
                        resubmittedAt: null,
                    };

                    // Clear submitted data if requested
                    if (clearSubmittedData) {
                        bankUpdateData.accountHolderName = null;
                        bankUpdateData.accountNumber = null;
                        bankUpdateData.bankId = null;
                        bankUpdateData.branchId = null;
                        bankUpdateData.bankStatementUrl = null;
                    }

                    await tx.bankDetails.update({
                        where: { id: seller.bankDetails.id },
                        data: bankUpdateData,
                    });
                }

                // Reset address details if exists
                if (seller.addressDetails) {
                    const addressUpdateData: any = {
                        status: 'DISABLED',
                        adminCommands: null,
                        // Clear timestamps
                        submittedAt: null,
                        approvedAt: null,
                        rejectedAt: null,
                    };

                    // Clear submitted data if requested
                    if (clearSubmittedData) {
                        // Business Address
                        addressUpdateData.businessContactName = null;
                        addressUpdateData.businessContactNumber = null;
                        addressUpdateData.businessAddressLine1 = null;
                        addressUpdateData.businessAddressLine2 = null;
                        addressUpdateData.businessCountryId = null;
                        addressUpdateData.businessProvinceId = null;
                        addressUpdateData.businessDistrictId = null;
                        addressUpdateData.businessCityId = null;
                        
                        // Warehouse Address
                        addressUpdateData.isWarehouseSameAsBusiness = false;
                        addressUpdateData.warehouseContactName = null;
                        addressUpdateData.warehouseContactNumber = null;
                        addressUpdateData.warehouseAddressLine1 = null;
                        addressUpdateData.warehouseAddressLine2 = null;
                        addressUpdateData.warehouseCountryId = null;
                        addressUpdateData.warehouseProvinceId = null;
                        addressUpdateData.warehouseDistrictId = null;
                        addressUpdateData.warehouseCityId = null;
                        
                        // Return Address
                        addressUpdateData.isReturnSameAsBusiness = false;
                        addressUpdateData.returnContactName = null;
                        addressUpdateData.returnContactNumber = null;
                        addressUpdateData.returnAddressLine1 = null;
                        addressUpdateData.returnAddressLine2 = null;
                        addressUpdateData.returnCountryId = null;
                        addressUpdateData.returnProvinceId = null;
                        addressUpdateData.returnDistrictId = null;
                        addressUpdateData.returnCityId = null;
                    }

                    await tx.sellerAddressDetails.update({
                        where: { id: seller.addressDetails.id },
                        data: addressUpdateData,
                    });
                }

                // Delete all review history
                await tx.sellerReview.deleteMany({
                    where: { sellerId },
                });
            });

            this.logger.log(
                `Seller ${seller.partnerId} reset to signup state by admin ${adminId}. Previous status: ${seller.registrationStatus}. Clear data: ${clearSubmittedData}`,
            );

            return {
                success: true,
                message: `Seller successfully reset to signup state${clearSubmittedData ? ' with all data cleared' : ' (review data only)'}`,
                seller: {
                    partnerId: seller.partnerId,
                    email: seller.email,
                    mobile: seller.mobile,
                    previousStatus: seller.registrationStatus,
                    newStatus: 'INCOMPLETE',
                },
                resetBy: {
                    adminId,
                    resetAt: new Date(),
                },
                dataCleared: clearSubmittedData,
            };
        } catch (error) {
            this.logger.error(`Failed to reset seller ${seller.partnerId}:`, error.message);
            throw new BadRequestException('Failed to reset seller to signup state');
        }
    }

    /**
     * Build a descriptive, extension-preserving download filename for a private
     * seller document so the "Download" action saves a human-readable file
     * (e.g. `nic-front.jpg`) instead of the raw S3 object basename.
     *
     * @param label    Friendly file label (e.g. "nic-front")
     * @param urlOrKey The stored S3 key or legacy full URL
     */
    private documentFileName(label: string, urlOrKey: string): string {
        const key = String(urlOrKey || '');
        const basename = key.split('/').pop() || '';
        const dot = basename.lastIndexOf('.');
        const ext =
            dot >= 0 && dot < basename.length - 1
                ? basename.slice(dot).toLowerCase()
                : '.jpg';
        return `${label}${ext}`;
    }
}
