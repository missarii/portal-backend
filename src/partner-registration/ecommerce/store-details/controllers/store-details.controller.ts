import {
    Controller,
    Post,
    Get,
    Put,
    Body,
    Req,
    UseGuards,
    HttpStatus,
    HttpCode,
} from '@nestjs/common';
import { StoreDetailsService } from '../services/store-details.service';
import { SubmitStoreDetailsDto } from '../dto/submit-store-details.dto';
import { UpdateStoreDetailsDto } from '../dto/update-store-details.dto';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

/**
 * Store Details Controller
 * Handles store registration endpoints for ecommerce sellers
 *
 * All endpoints require seller JWT authentication
 *
 * Base path: /partners/ecommerce/registration/store
 */
@Controller('partners/ecommerce/registration/store')
@UseGuards(SellerJwtAuthGuard)
export class StoreDetailsController {
    constructor(private readonly storeDetailsService: StoreDetailsService) { }

    /**
     * Initialize store for authenticated seller
     * Called after authentication is complete
     * Creates an empty store with storeId generated from partnerId
     *
     * POST /partners/ecommerce/registration/store/initialize
     *
     * @returns Store details with storeId
     */
    @Post('initialize')
    @HttpCode(HttpStatus.CREATED)
    async initializeStore(@Req() req: any) {
        const { id: sellerId, partnerId } = req.user;

        const store = await this.storeDetailsService.initializeStore(sellerId, partnerId);

        return {
            success: true,
            message: 'Store initialized successfully',
            data: store,
        };
    }

    /**
     * Submit store details (Step 1 of registration)
     * Requires store name and at least one Level 1 category
     * Changes store status to PENDING for admin review
     *
     * POST /partners/ecommerce/registration/store/submit
     *
     * @param dto - Store details (storeName, categoryIds)
     * @returns Updated store with PENDING status
     */
    @Post('submit')
    @HttpCode(HttpStatus.OK)
    async submitStoreDetails(
        @Req() req: any,
        @Body() dto: SubmitStoreDetailsDto,
    ) {
        const { id: sellerId } = req.user;

        const store = await this.storeDetailsService.submitStoreDetails(sellerId, dto);

        return {
            success: true,
            message: 'Store details submitted successfully. Awaiting admin approval.',
            data: store,
        };
    }

    /**
     * Get store details for authenticated seller
     *
     * GET /partners/ecommerce/registration/store
     *
     * @returns Store details or null if not initialized
     */
    @Get()
    async getStoreDetails(@Req() req: any) {
        const { id: sellerId } = req.user;

        const store = await this.storeDetailsService.getStoreDetails(sellerId);

        return {
            success: true,
            message: store ? 'Store details retrieved successfully' : 'Store not initialized',
            data: store,
        };
    }

    /**
     * Update store details
     * Only allowed when store status is ACTIVE (not yet submitted) or REJECTED
     *
     * PUT /partners/ecommerce/registration/store
     *
     * @param dto - Fields to update (all optional)
     * @returns Updated store details
     */
    @Put()
    async updateStoreDetails(
        @Req() req: any,
        @Body() dto: UpdateStoreDetailsDto,
    ) {
        const { id: sellerId } = req.user;

        const store = await this.storeDetailsService.updateStoreDetails(sellerId, dto);

        return {
            success: true,
            message: 'Store details updated successfully',
            data: store,
        };
    }

    /**
     * Get overall registration status showing all steps
     * Includes account, verification, store, business, bank, and address details status
     *
     * GET /partners/ecommerce/registration/store/status
     *
     * @returns Registration status for all steps
     */
    @Get('status')
    async getRegistrationStatus(@Req() req: any) {
        const { id: sellerId } = req.user;

        const status = await this.storeDetailsService.getRegistrationStatus(sellerId);

        return {
            success: true,
            message: 'Registration status retrieved successfully',
            data: status,
        };
    }
}
