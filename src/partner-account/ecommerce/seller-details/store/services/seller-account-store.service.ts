import {
    Injectable,
    Logger,
    NotFoundException,
    BadRequestException,
    ConflictException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { buildStoreUrl } from '../../../../../common/helpers/store-url.helper';
import { CART_VALIDATION_QUEUE } from '../../../../../cart/processors/cart-validation.processor';
import {
    StoreAccountResponseDto,
    CategoryResponse,
    UpdateStoreNameDto,
    UpdateStoreCategoriesDto,
    ActivateHolidayModeDto,
} from '../dto';

/**
 * Seller Account Store Service
 * Handles store management for sellers in their account section
 *
 * Features:
 * - Get complete store details
 * - Update store name (with 180-day restriction)
 * - Update categories
 * - Upload/update store logo
 * - Upload/update store banner
 * - Activate/deactivate holiday mode
 */
@Injectable()
export class SellerAccountStoreService {
    private readonly logger = new Logger(SellerAccountStoreService.name);
    private readonly STORE_NAME_UPDATE_COOLDOWN_DAYS = 180;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
        @InjectQueue(CART_VALIDATION_QUEUE)
        private readonly cartValidationQueue: Queue,
    ) {}

    /**
     * Get complete store details for seller account
     *
     * @param sellerId - The seller account ID
     * @returns Complete store details with category information
     */
    async getStoreDetails(sellerId: string): Promise<StoreAccountResponseDto> {
        this.logger.log(`Getting store details for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        return this.mapToStoreAccountResponse(store);
    }

    /**
     * Submit store name change for admin approval
     * Restricted to once every 180 days after approval
     * Creates pending change instead of directly updating
     *
     * @param sellerId - The seller account ID
     * @param dto - New store name
     * @returns Updated store details with pending status
     */
    async updateStoreName(
        sellerId: string,
        dto: UpdateStoreNameDto,
    ): Promise<{
        success: boolean;
        message: string;
        data: StoreAccountResponseDto;
    }> {
        this.logger.log(`Submitting store name change for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        // Check if there's already a pending change
        if (store.pendingStoreNameReviewStatus === 'PENDING') {
            throw new BadRequestException(
                'You already have a pending store name change awaiting admin review',
            );
        }

        // Check 180-day restriction (only if not first update and not resubmitting after rejection)
        if (
            store.storeNameLastUpdatedAt &&
            store.pendingStoreNameReviewStatus !== 'REJECTED'
        ) {
            const now = new Date();
            const canUpdateAfter = store.storeNameCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const daysRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) /
                        (1000 * 60 * 60 * 24),
                );
                throw new BadRequestException(
                    `Store name can only be changed once every ${this.STORE_NAME_UPDATE_COOLDOWN_DAYS} days. You can change again in ${daysRemaining} days.`,
                );
            }
        }

        // Validate store name uniqueness (case-insensitive)
        const storeNameLower = dto.storeName.toLowerCase().trim();
        const existingStore = await this.prisma.store.findFirst({
            where: {
                storeNameLower,
                NOT: { id: store.id },
            },
        });

        if (existingStore) {
            throw new ConflictException(
                'Store name already exists. Please choose another name.',
            );
        }

        // Generate new store URL with the seller CUID used by mobile deep links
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

        // Create pending change for admin review
        const updatedStore = await this.prisma.store.update({
            where: { id: store.id },
            data: {
                pendingStoreName: dto.storeName.trim(),
                pendingStoreNameUrl: storeUrl,
                pendingStoreNameOriginalName: store.storeName,
                pendingStoreNameSubmittedAt: new Date(),
                pendingStoreNameReviewStatus: 'PENDING',
                // Clear rejection info if resubmitting
                pendingStoreNameReviewReasons: [],
                pendingStoreNameCustomReason: null,
                pendingStoreNameReviewedAt: null,
                pendingStoreNameReviewedBy: null,
                pendingStoreNameAutoRevertAt: null,
            },
        });

        this.logger.log(
            `Store name change submitted for review: ${store.storeId}`,
        );
        return {
            success: true,
            message: 'Store name change submitted for admin review',
            data: await this.mapToStoreAccountResponse(updatedStore),
        };
    }

    /**
     * Update store categories
     *
     * @param sellerId - The seller account ID
     * @param dto - New category IDs
     * @returns Updated store details
     */
    async updateCategories(
        sellerId: string,
        dto: UpdateStoreCategoriesDto,
    ): Promise<StoreAccountResponseDto> {
        this.logger.log(`Updating categories for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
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

        // Update categories in a transaction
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

            // Update store with new category IDs
            return tx.store.update({
                where: { id: store.id },
                data: {
                    categoryIds: dto.categoryIds,
                },
            });
        });

        this.logger.log(
            `Categories updated successfully for store: ${store.storeId}`,
        );
        return this.mapToStoreAccountResponse(updatedStore);
    }

    /**
     * Upload store logo
     * Automatically deletes the old logo from S3 if one exists
     *
     * @param sellerId - The seller account ID
     * @param file - Logo image file
     * @returns Updated store details with logo URL
     */
    async uploadLogo(
        sellerId: string,
        file: Express.Multer.File,
    ): Promise<StoreAccountResponseDto> {
        this.logger.log(`Uploading logo for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        // Get seller to access partnerId
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        // Delete old logo from S3 if exists
        if (store.logo) {
            try {
                await this.s3Service.deleteFile(store.logo);
                this.logger.log(`Old logo deleted from S3: ${store.logo}`);
            } catch (error) {
                this.logger.warn(
                    `Failed to delete old logo from S3: ${error.message}`,
                );
                // Continue with upload even if deletion fails
            }
        }

        // Upload new logo to S3
        const logoUrl = await this.s3Service.uploadStoreLogo(
            file,
            seller.partnerId,
        );

        // Update store with logo URL
        const updatedStore = await this.prisma.store.update({
            where: { id: store.id },
            data: { logo: logoUrl },
        });

        this.logger.log(
            `Logo uploaded successfully for store: ${store.storeId}`,
        );
        return this.mapToStoreAccountResponse(updatedStore);
    }

    /**
     * Upload store banner
     * Automatically deletes the old banner from S3 if one exists
     *
     * @param sellerId - The seller account ID
     * @param file - Banner image file
     * @returns Updated store details with banner URL
     */
    async uploadBanner(
        sellerId: string,
        file: Express.Multer.File,
    ): Promise<StoreAccountResponseDto> {
        this.logger.log(`Uploading banner for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        // Get seller to access partnerId
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
        });

        if (!seller) {
            throw new NotFoundException('Seller not found');
        }

        // Delete old banner from S3 if exists
        if (store.banner) {
            try {
                await this.s3Service.deleteFile(store.banner);
                this.logger.log(`Old banner deleted from S3: ${store.banner}`);
            } catch (error) {
                this.logger.warn(
                    `Failed to delete old banner from S3: ${error.message}`,
                );
                // Continue with upload even if deletion fails
            }
        }

        // Upload new banner to S3
        const bannerUrl = await this.s3Service.uploadStoreBanner(
            file,
            seller.partnerId,
        );

        // Update store with banner URL
        const updatedStore = await this.prisma.store.update({
            where: { id: store.id },
            data: { banner: bannerUrl },
        });

        this.logger.log(
            `Banner uploaded successfully for store: ${store.storeId}`,
        );
        return this.mapToStoreAccountResponse(updatedStore);
    }

    /**
     * Activate holiday mode
     * If end date is not provided, holiday mode will remain active until manually deactivated
     *
     * @param sellerId - The seller account ID
     * @param dto - Holiday mode start date and optional end date
     * @returns Updated store details with holiday mode activated
     */
    async activateHolidayMode(
        sellerId: string,
        dto: ActivateHolidayModeDto,
    ): Promise<StoreAccountResponseDto> {
        this.logger.log(`Activating holiday mode for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        // Parse and validate start date
        const startDate = new Date(dto.startDate);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Validate start date
        if (startDate < today) {
            throw new BadRequestException('Start date cannot be in the past');
        }

        // Parse and validate end date (optional)
        let endDate: Date | null = null;
        if (dto.endDate) {
            endDate = new Date(dto.endDate);

            // Validate end date if provided
            if (endDate <= startDate) {
                throw new BadRequestException(
                    'End date must be after start date',
                );
            }
        }

        // Update store with holiday mode
        const updatedStore = await this.prisma.store.update({
            where: { id: store.id },
            data: {
                isHolidayMode: true,
                holidayModeStartDate: startDate,
                holidayModeEndDate: endDate, // Will be null if not provided
            },
        });

        const logMessage = endDate
            ? `Holiday mode activated from ${startDate.toISOString()} to ${endDate.toISOString()}`
            : `Holiday mode activated from ${startDate.toISOString()} until manually deactivated`;
        this.logger.log(`${logMessage} for store: ${store.storeId}`);

        await this.cartValidationQueue.add('store-holiday-enable', {
            sellerId,
        });

        return this.mapToStoreAccountResponse(updatedStore);
    }

    /**
     * Deactivate holiday mode
     *
     * @param sellerId - The seller account ID
     * @returns Updated store details with holiday mode deactivated
     */
    async deactivateHolidayMode(
        sellerId: string,
    ): Promise<StoreAccountResponseDto> {
        this.logger.log(`Deactivating holiday mode for seller: ${sellerId}`);

        const store = await this.prisma.store.findUnique({
            where: { sellerId },
        });

        if (!store) {
            throw new NotFoundException('Store not found');
        }

        if (!store.isHolidayMode) {
            throw new BadRequestException('Holiday mode is not active');
        }

        // Update store to deactivate holiday mode
        const updatedStore = await this.prisma.store.update({
            where: { id: store.id },
            data: {
                isHolidayMode: false,
                holidayModeStartDate: null,
                holidayModeEndDate: null,
                holidayModeAutoEnabled: false, // Reset auto-enabled flag
            },
        });

        this.logger.log(`Holiday mode deactivated for store: ${store.storeId}`);
        await this.cartValidationQueue.add('store-holiday-disable', {
            sellerId,
        });
        return this.mapToStoreAccountResponse(updatedStore);
    }

    /**
     * Map Prisma store result to StoreAccountResponseDto
     */
    private async mapToStoreAccountResponse(
        store: any,
    ): Promise<StoreAccountResponseDto> {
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

        // Calculate if store name can be updated
        const now = new Date();
        let canUpdateStoreName = true;
        let storeNameCanUpdateAfter: Date | null = null;
        let hoursRemaining = 0;

        if (store.storeNameLastUpdatedAt) {
            storeNameCanUpdateAfter = new Date(
                store.storeNameLastUpdatedAt.getTime() +
                    this.STORE_NAME_UPDATE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
            );
            canUpdateStoreName = now >= storeNameCanUpdateAfter;
        }

        // Determine store name status
        let storeNameStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' =
            'ACTIVE';
        if (store.pendingStoreNameReviewStatus === 'PENDING') {
            storeNameStatus = 'PENDING_REVIEW';
        } else if (store.pendingStoreNameReviewStatus === 'REJECTED') {
            storeNameStatus = 'REJECTED';
        }

        // Build review info if there's a pending change
        let storeNameReviewInfo: any = undefined;
        if (store.pendingStoreNameReviewStatus) {
            storeNameReviewInfo = {
                status: store.pendingStoreNameReviewStatus,
                submittedAt: store.pendingStoreNameSubmittedAt,
                pendingName: store.pendingStoreName,
                originalName: store.pendingStoreNameOriginalName,
            };

            if (store.pendingStoreNameReviewStatus === 'REJECTED') {
                hoursRemaining = store.pendingStoreNameAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (store.pendingStoreNameAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                // Resolve stored reason codes to human-readable labels
                const codes: string[] =
                    store.pendingStoreNameReviewReasons || [];
                let resolvedReasons: string[] = codes;
                if (codes.length) {
                    const rows = await this.prisma.rejectionReason.findMany({
                        where: { code: { in: codes }, isActive: true },
                        select: { code: true, label: true },
                    });
                    const map = new Map(
                        rows
                            .filter((r) => r.code)
                            .map((r) => [r.code!, r.label]),
                    );
                    resolvedReasons = codes.map((c) => map.get(c) ?? c);
                }

                storeNameReviewInfo.rejectedAt =
                    store.pendingStoreNameReviewedAt;
                storeNameReviewInfo.reasons = resolvedReasons;
                storeNameReviewInfo.customReason =
                    store.pendingStoreNameCustomReason;
                storeNameReviewInfo.autoRevertAt =
                    store.pendingStoreNameAutoRevertAt;
                storeNameReviewInfo.hoursRemaining = hoursRemaining;
                storeNameReviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status
        if (storeNameStatus === 'PENDING_REVIEW') {
            canUpdateStoreName = false; // Cannot update while pending review
        } else if (storeNameStatus === 'REJECTED') {
            canUpdateStoreName = hoursRemaining > 0; // Can resubmit within 48h window
        }
        // For ACTIVE status, canUpdateStoreName remains based on the 180-day cooldown calculation above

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
            holidayModeAutoEnabled: store.holidayModeAutoEnabled,
            status: store.status,
            storeNameStatus,
            storeNameLastUpdatedAt: store.storeNameLastUpdatedAt,
            storeNameCanUpdateAfter,
            canUpdateStoreName,
            storeNameReviewInfo,
            createdAt: store.createdAt,
            updatedAt: store.updatedAt,
        };
    }
}
