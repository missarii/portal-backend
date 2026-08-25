import {
    Injectable,
    Logger,
    BadRequestException,
    ConflictException,
    NotFoundException,
    Inject,
    forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { StoreIdGeneratorService } from './store-id-generator.service';
import { SubmitStoreDetailsDto } from '../dto/submit-store-details.dto';
import { UpdateStoreDetailsDto } from '../dto/update-store-details.dto';
import {
    StoreResponseDto,
    CategoryResponse,
    RegistrationStatusResponseDto,
} from '../dto/store-response.dto';
import { StoreStatus } from '@prisma/client';
import { BusinessDetailsService } from '../../business-details/services/business-details.service';
import { SellerManagementService } from '../../../../admin/seller-management/services/seller-management.service';
import { buildStoreUrl } from '../../../../common/helpers/store-url.helper';

/**
 * Store Details Service
 * Handles store registration and management for sellers
 *
 * Store Lifecycle:
 * 1. initializeStore - Called after seller completes authentication (creates empty store with storeId)
 * 2. submitStoreDetails - Seller submits store name and categories (status changes to PENDING)
 *    -> Triggers BusinessDetails status change from DISABLED to ACTIVE
 * 3. updateStoreDetails - Seller can update store details (if status allows)
 * 4. Admin approval/rejection - Admin changes status to APPROVED or REJECTED
 */
@Injectable()
export class StoreDetailsService {
    private readonly logger = new Logger(StoreDetailsService.name);

    constructor(
        private prisma: PrismaService,
        private storeIdGenerator: StoreIdGeneratorService,
        @Inject(forwardRef(() => BusinessDetailsService))
        private businessDetailsService: BusinessDetailsService,
        private sellerManagementService: SellerManagementService,
    ) {}

    /**
     * Initialize a store for a seller after authentication is complete
     * Creates an empty store with only storeId generated from partnerId
     *
     * @param sellerId - The seller account ID (CUID)
     * @param partnerId - The partner ID (PP-XX-XX-XXXXXXXX format)
     * @returns The created store
     */
    async initializeStore(
        sellerId: string,
        partnerId: string,
    ): Promise<StoreResponseDto> {
        this.logger.log(`Initializing store for seller: ${sellerId}`);

        // Check if store already exists for this seller
        const existingStore = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (existingStore) {
            this.logger.log(`Store already exists for seller: ${sellerId}`);
            return this.mapToStoreResponse(existingStore);
        }

        // Generate store ID from partner ID
        const storeId =
            this.storeIdGenerator.generateStoreIdFromPartnerId(partnerId);

        // Create the store
        const store = await this.prisma.store.create({
            data: {
                storeId,
                sellerId,
                status: StoreStatus.ACTIVE,
                categoryIds: [],
            },
        });

        this.logger.log(`Store initialized with ID: ${store.storeId}`);
        return this.mapToStoreResponse(store);
    }

    /**
     * Submit store details (Step 1 of registration)
     * Validates store name uniqueness and categories, then updates store status to PENDING
     * Handles both initial submission and resubmission after rejection
     *
     * @param sellerId - The seller account ID
     * @param dto - Store details to submit
     * @returns Updated store with status PENDING or RESUBMITTED
     */
    async submitStoreDetails(
        sellerId: string,
        dto: SubmitStoreDetailsDto,
    ): Promise<StoreResponseDto> {
        this.logger.log(`Submitting store details for seller: ${sellerId}`);

        // Get the store
        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException(
                'Store not found. Please complete authentication first.',
            );
        }

        // Check if store is in a state that allows submission
        if (store.status === StoreStatus.PENDING) {
            throw new BadRequestException(
                'Store details are already submitted and pending review.',
            );
        }

        if (store.status === StoreStatus.APPROVED) {
            throw new BadRequestException(
                'Store is already approved. Use update endpoint instead.',
            );
        }

        // Determine if this is a resubmission
        const isResubmission = store.status === StoreStatus.REJECTED;

        // Validate store name uniqueness (case-insensitive)
        const storeNameLower = dto.storeName.toLowerCase().trim();
        const existingStoreName = await this.prisma.store.findFirst({
            where: {
                storeNameLower,
                NOT: { id: store.id },
            },
        });

        if (existingStoreName) {
            throw new ConflictException(
                'Store name already exists, please choose another name',
            );
        }

        // Generate store URL from store name and seller CUID
        const storeUrl = buildStoreUrl(dto.storeName, sellerId);

        // Validate store URL uniqueness
        const existingStoreUrl = await this.prisma.store.findFirst({
            where: {
                url: storeUrl,
                NOT: { id: store.id },
            },
        });

        if (existingStoreUrl) {
            throw new ConflictException(
                'Store URL already exists. Please choose a different store name.',
            );
        }

        // Validate that all category IDs are valid Level 1 categories
        const categories = await this.prisma.category.findMany({
            where: {
                id: { in: dto.categoryIds },
                level: 1,
                isActive: true,
            },
        });

        if (categories.length !== dto.categoryIds.length) {
            const foundIds = categories.map((c) => c.id);
            const invalidIds = dto.categoryIds.filter(
                (id) => !foundIds.includes(id),
            );
            throw new BadRequestException(
                `Invalid category IDs: ${invalidIds.join(', ')}. Categories must be active Level 1 categories.`,
            );
        }

        // Update store with details in a transaction (maintain both categoryIds and junction table)
        const updatedStore = await this.prisma.$transaction(async (tx) => {
            // Delete existing category relations
            await tx.storeCategory.deleteMany({
                where: { storeId: store.id },
            });

            // Create new category relations
            await tx.storeCategory.createMany({
                data: dto.categoryIds.map((categoryId) => ({
                    storeId: store.id,
                    categoryId,
                })),
            });

            // Prepare update data
            const updateData: any = {
                storeName: dto.storeName.trim(),
                storeNameLower,
                url: storeUrl,
                categoryIds: dto.categoryIds,
                status: isResubmission
                    ? StoreStatus.RESUBMITTED
                    : StoreStatus.PENDING,
                submittedAt: isResubmission ? store.submittedAt : new Date(),
            };

            // If resubmitting, clear rejection reasons and set resubmittedAt
            if (isResubmission) {
                updateData.resubmittedAt = new Date();
                updateData.storeNameReviewStatus = 'PENDING';
                updateData.storeNameReviewReasons = [];
                updateData.storeNameCustomReason = null;
                updateData.adminCommands = null;
            }

            // Update store with categoryIds array (denormalized for quick access)
            return tx.store.update({
                where: { id: store.id },
                data: updateData,
            });
        });

        // Trigger Business Details initialization (status DISABLED -> ACTIVE)
        try {
            const seller = await this.prisma.sellerAccount.findUnique({
                where: { id: sellerId },
            });

            if (seller) {
                await this.businessDetailsService.initializeBusinessDetails(
                    sellerId,
                    seller.partnerId,
                    updatedStore.storeId,
                );
                this.logger.log(
                    `Business details initialized for seller: ${sellerId}`,
                );
            }
        } catch (error) {
            this.logger.error(
                `Failed to initialize business details: ${error.message}`,
                error.stack,
            );
            // Don't fail the whole operation if business details initialization fails
        }

        // Recalculate registration status after submission
        try {
            await this.sellerManagementService.recalculateRegistrationStatus(
                sellerId,
            );
        } catch (err) {
            this.logger.error(
                `Failed to recalculate registration status: ${err.message}`,
            );
        }

        this.logger.log(
            `Store details submitted for store: ${updatedStore.storeId}`,
        );
        return this.mapToStoreResponse(updatedStore);
    }

    /**
     * Get store details for a seller
     *
     * @param sellerId - The seller account ID
     * @returns Store details or null if not found
     */
    async getStoreDetails(sellerId: string): Promise<StoreResponseDto | null> {
        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            return null;
        }

        return this.mapToStoreResponse(store);
    }

    /**
     * Update store details
     * Only allowed when store is ACTIVE or REJECTED (after modifications)
     *
     * @param sellerId - The seller account ID
     * @param dto - Store details to update
     * @returns Updated store
     */
    async updateStoreDetails(
        sellerId: string,
        dto: UpdateStoreDetailsDto,
    ): Promise<StoreResponseDto> {
        this.logger.log(`Updating store details for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found.');
        }

        // Check if store is in a state that allows updates
        if (store.status === StoreStatus.PENDING) {
            throw new BadRequestException(
                'Cannot update store while review is pending.',
            );
        }

        // Build update data
        const updateData: any = {};

        // Handle store name update
        if (dto.storeName !== undefined) {
            const storeNameLower = dto.storeName.toLowerCase().trim();

            // Check uniqueness
            const existingStoreName = await this.prisma.store.findFirst({
                where: {
                    storeNameLower,
                    NOT: { id: store.id },
                },
            });

            if (existingStoreName) {
                throw new ConflictException(
                    'Store name already exists, please choose another name',
                );
            }

            // Generate new store URL from updated store name and seller CUID
            const storeUrl = buildStoreUrl(dto.storeName, sellerId);

            // Validate store URL uniqueness
            const existingStoreUrl = await this.prisma.store.findFirst({
                where: {
                    url: storeUrl,
                    NOT: { id: store.id },
                },
            });

            if (existingStoreUrl) {
                throw new ConflictException(
                    'Store URL already exists. Please choose a different store name.',
                );
            }

            updateData.storeName = dto.storeName.trim();
            updateData.storeNameLower = storeNameLower;
            updateData.url = storeUrl;
        }

        // Handle optional fields
        if (dto.description !== undefined) {
            updateData.description = dto.description;
        }

        if (dto.logo !== undefined) {
            updateData.logo = dto.logo;
        }

        if (dto.banner !== undefined) {
            updateData.banner = dto.banner;
        }

        // Handle categories update
        if (dto.categoryIds !== undefined && dto.categoryIds.length > 0) {
            // Validate categories
            const categories = await this.prisma.category.findMany({
                where: {
                    id: { in: dto.categoryIds },
                    level: 1,
                    isActive: true,
                },
            });

            if (categories.length !== dto.categoryIds.length) {
                const foundIds = categories.map((c) => c.id);
                const invalidIds = dto.categoryIds.filter(
                    (id) => !foundIds.includes(id),
                );
                throw new BadRequestException(
                    `Invalid category IDs: ${invalidIds.join(', ')}. Categories must be active Level 1 categories.`,
                );
            }

            updateData.categoryIds = dto.categoryIds;
        }

        // Update store in a transaction (maintain both categoryIds and junction table)
        const updatedStore = await this.prisma.$transaction(async (tx) => {
            // If categories are being updated, sync the junction table
            if (dto.categoryIds !== undefined && dto.categoryIds.length > 0) {
                // Delete existing category relations
                await tx.storeCategory.deleteMany({
                    where: { storeId: store.id },
                });

                // Create new category relations
                await tx.storeCategory.createMany({
                    data: dto.categoryIds.map((categoryId) => ({
                        storeId: store.id,
                        categoryId,
                    })),
                });
            }

            // Update store
            return tx.store.update({
                where: { id: store.id },
                data: updateData,
            });
        });

        this.logger.log(
            `Store details updated for store: ${updatedStore.storeId}`,
        );
        return this.mapToStoreResponse(updatedStore);
    }

    /**
     * Get registration status for a seller
     * Shows status of all registration steps
     *
     * @param sellerId - The seller account ID
     * @returns Registration status for all steps
     */
    async getRegistrationStatus(
        sellerId: string,
    ): Promise<RegistrationStatusResponseDto> {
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
            throw new NotFoundException('Seller account not found.');
        }

        // Determine next step based on registration flow
        let nextStep: string | null = null;

        // Step 1: Mobile and Email Verification
        if (!seller.mobileVerified) {
            nextStep = 'VERIFY_MOBILE';
        } else if (!seller.emailVerified) {
            nextStep = 'VERIFY_EMAIL';
        }
        // Step 2: Store Details
        else if (!seller.store) {
            nextStep = 'INITIALIZE_STORE';
        } else if (
            seller.store.status === StoreStatus.ACTIVE &&
            !seller.store.storeName
        ) {
            nextStep = 'SUBMIT_STORE_DETAILS';
        } else if (seller.store.status === StoreStatus.REJECTED) {
            nextStep = 'RESUBMIT_STORE_DETAILS';
        }
        // Step 3: Business Details (after store submitted)
        else if (seller.store.status === StoreStatus.PENDING) {
            // Store is pending, check business details
            if (
                !seller.businessDetails ||
                seller.businessDetails.status === 'DISABLED'
            ) {
                nextStep = 'WAITING_FOR_BUSINESS_DETAILS_ACTIVATION';
            } else if (
                seller.businessDetails.status === 'ACTIVE' &&
                !seller.businessDetails.businessType
            ) {
                nextStep = 'SUBMIT_BUSINESS_DETAILS';
            } else if (seller.businessDetails.status === 'REJECTED') {
                nextStep = 'RESUBMIT_BUSINESS_DETAILS';
            }
            // Step 4: Bank Details (after business submitted)
            else if (seller.businessDetails.status === 'PENDING') {
                // Business is pending, check bank details
                if (
                    !seller.bankDetails ||
                    seller.bankDetails.status === 'DISABLED'
                ) {
                    nextStep = 'WAITING_FOR_BANK_DETAILS_ACTIVATION';
                } else if (
                    seller.bankDetails.status === 'ACTIVE' &&
                    !seller.bankDetails.accountNumber
                ) {
                    nextStep = 'SUBMIT_BANK_DETAILS';
                } else if (seller.bankDetails.status === 'REJECTED') {
                    nextStep = 'RESUBMIT_BANK_DETAILS';
                }
                // Step 5: Address Details (after bank submitted)
                else if (seller.bankDetails.status === 'PENDING') {
                    if (
                        !seller.addressDetails ||
                        seller.addressDetails.status === 'DISABLED'
                    ) {
                        nextStep = 'WAITING_FOR_ADDRESS_DETAILS_ACTIVATION';
                    } else if (seller.addressDetails.status === 'ACTIVE') {
                        nextStep = 'SUBMIT_ADDRESS_DETAILS';
                    } else if (seller.addressDetails.status === 'REJECTED') {
                        nextStep = 'RESUBMIT_ADDRESS_DETAILS';
                    } else if (
                        seller.addressDetails.status === 'PENDING' ||
                        seller.addressDetails.status === 'RESUBMITTED'
                    ) {
                        nextStep = 'WAITING_FOR_ADMIN_APPROVAL';
                    } else if (seller.addressDetails.status === 'APPROVED') {
                        nextStep = 'WAITING_FOR_ADMIN_APPROVAL';
                    }
                } else if (seller.bankDetails.status === 'APPROVED') {
                    nextStep = 'WAITING_FOR_ADMIN_APPROVAL';
                }
            } else if (seller.businessDetails.status === 'APPROVED') {
                nextStep = 'WAITING_FOR_ADMIN_APPROVAL';
            }
        }
        // All steps approved by admin
        else if (seller.store.status === StoreStatus.APPROVED) {
            if (
                seller.businessDetails?.status === 'APPROVED' &&
                seller.bankDetails?.status === 'APPROVED' &&
                seller.addressDetails?.status === 'APPROVED'
            ) {
                nextStep = 'REGISTRATION_COMPLETE';
            } else {
                nextStep = 'WAITING_FOR_ADMIN_APPROVAL';
            }
        }

        return {
            partnerId: seller.partnerId,
            accountStatus: {
                isCreated: true,
                ...(true && { status: 'APPROVED' }),
                createdAt: seller.createdAt,
            },
            verificationStatus: {
                mobileVerified: seller.mobileVerified,
                emailVerified: seller.emailVerified,
                ...(seller.mobileVerified &&
                    seller.emailVerified && { status: 'APPROVED' }),
            },
            storeDetailsStatus: {
                isInitialized: !!seller.store,
                storeId: seller.store?.storeId || null,
                storeName: seller.store?.storeName || null,
                status: seller.store?.status || null,
                submittedAt: seller.store?.submittedAt || null,
                approvedAt: seller.store?.approvedAt || null,
                rejectedAt: seller.store?.rejectedAt || null,
                adminComments: seller.store?.adminCommands || null,
            },
            businessDetailsStatus: {
                isInitialized: !!seller.businessDetails,
                businessType: seller.businessDetails?.businessType || null,
                status: seller.businessDetails?.status || null,
                submittedAt: seller.businessDetails?.submittedAt || null,
                approvedAt: seller.businessDetails?.approvedAt || null,
                rejectedAt: seller.businessDetails?.rejectedAt || null,
                adminComments: seller.businessDetails?.adminCommands || null,
            },
            bankDetailsStatus: {
                isInitialized: !!seller.bankDetails,
                accountNumber: seller.bankDetails?.accountNumber || null,
                status: seller.bankDetails?.status || null,
                submittedAt: seller.bankDetails?.submittedAt || null,
                approvedAt: seller.bankDetails?.approvedAt || null,
                rejectedAt: seller.bankDetails?.rejectedAt || null,
                adminComments: seller.bankDetails?.adminCommands || null,
            },
            addressDetailsStatus: {
                isInitialized: !!seller.addressDetails,
                status: seller.addressDetails?.status || null,
                submittedAt: seller.addressDetails?.submittedAt || null,
                approvedAt: seller.addressDetails?.approvedAt || null,
                rejectedAt: seller.addressDetails?.rejectedAt || null,
                adminComments: seller.addressDetails?.adminCommands || null,
            },
            overallStatus: {
                isRegistrationComplete: seller.isRegistrationComplete,
                nextStep,
            },
        };
    }

    /**
     * Map Prisma store result to StoreResponseDto
     * Fetches category details from the database for the stored categoryIds
     */
    private async mapToStoreResponse(store: any): Promise<StoreResponseDto> {
        // Fetch category details if there are categoryIds
        let categories: CategoryResponse[] = [];

        if (store.categoryIds && store.categoryIds.length > 0) {
            const categoryData = await this.prisma.category.findMany({
                where: {
                    id: { in: store.categoryIds },
                },
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    iconUrl: true,
                },
            });

            categories = categoryData.map((c) => ({
                id: c.id,
                name: c.name,
                slug: c.slug,
                iconUrl: c.iconUrl,
            }));
        }

        return {
            id: store.id,
            storeId: store.storeId,
            storeName: store.storeName,
            description: store.description,
            categories,
            logo: store.logo,
            banner: store.banner,
            // Build on response so existing rows with legacy slug-only URLs are corrected.
            url: store.storeName
                ? buildStoreUrl(store.storeName, store.sellerId)
                : store.url,
            isHolidayMode: store.isHolidayMode,
            holidayModeStartDate: store.holidayModeStartDate,
            holidayModeEndDate: store.holidayModeEndDate,
            status: store.status,
            createdAt: store.createdAt,
            updatedAt: store.updatedAt,
            submittedAt: store.submittedAt,
            approvedAt: store.approvedAt,
            rejectedAt: store.rejectedAt,
        };
    }
}
