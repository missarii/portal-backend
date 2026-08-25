import { Controller, Get, Post, Param, Body, Query, UseGuards, Request } from '@nestjs/common';
import { SellerAccountChangesService } from '../services/seller-account-changes.service';
import { AdminJwtAuthGuard } from '../../auth/guards/admin-jwt-auth.guard';
import {
    ApproveChangeDto,
    RejectChangeDto,
    ReviewStoreNameUpdateDto,
    ReviewBusinessDetailsUpdateDto,
    ReviewBankDetailsUpdateDto,
    ReviewAddressDetailsUpdateDto,
} from '../dto/pending-changes-response.dto';

/**
 * Admin controller for reviewing seller account changes
 */
@UseGuards(AdminJwtAuthGuard)
@Controller('admin/seller-accounts')
export class SellerAccountChangesController {
    constructor(
        private readonly sellerAccountChangesService: SellerAccountChangesService,
    ) { }

    /**
     * GET /admin/seller-accounts/pending-changes
     * Get all pending changes across all modules with pagination
     * Query parameters:
     *   - status: Filter by status (e.g., 'PENDING')
     *   - changeType: Filter by change type (e.g., 'COMPANY_INFO')
     *   - sellerId: Filter by seller ID
     *   - page: Page number (default: 1)
     *   - limit: Items per page (default: 20, max: 100)
     */
    @Get('pending-changes')
    async getAllPendingChanges(
        @Query('status') status?: string,
        @Query('changeType') changeType?: string,
        @Query('sellerId') sellerId?: string,
        @Query('page') page: number = 1,
        @Query('limit') limit: number = 20,
    ) {
        // Ensure pagination parameters are valid
        const parsedPage = Math.max(1, isNaN(Number(page)) ? 1 : Number(page));
        const parsedLimit = Math.min(100, Math.max(1, isNaN(Number(limit)) ? 20 : Number(limit)));

        const { sellers, pagination } = await this.sellerAccountChangesService.getAllPendingChanges({
            status,
            changeType,
            sellerId,
            page: parsedPage,
            limit: parsedLimit,
        });
        return { success: true, sellers, pagination };
    }

    /**
     * POST /admin/seller-accounts/pending-changes/:changeId/approve
     * Approve a pending change (DEPRECATED - use field-level review endpoints instead)
     */
    @Post('pending-changes/:changeId/approve')
    async approveChange(
        @Param('changeId') changeId: string,
        @Body() dto: ApproveChangeDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id; // From JWT token

        // Route to appropriate approve method based on changeId prefix
        if (changeId.startsWith('storeName_')) {
            return await this.sellerAccountChangesService.approveStoreNameChange(
                changeId,
                adminId,
                dto,
            );
        }
        // TODO: Add other change types

        throw new Error('Invalid change ID');
    }

    /**
     * POST /admin/seller-accounts/pending-changes/:changeId/reject
     * Reject a pending change (DEPRECATED - use field-level review endpoints instead)
     */
    @Post('pending-changes/:changeId/reject')
    async rejectChange(
        @Param('changeId') changeId: string,
        @Body() dto: RejectChangeDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id; // From JWT token

        // Route to appropriate reject method based on changeId prefix
        if (changeId.startsWith('storeName_')) {
            return await this.sellerAccountChangesService.rejectStoreNameChange(
                changeId,
                adminId,
                dto,
            );
        }
        // TODO: Add other change types

        throw new Error('Invalid change ID');
    }

    // ============================================
    // FIELD-LEVEL REVIEW ENDPOINTS (Registration Pattern)
    // ============================================

    /**
     * POST /admin/seller-accounts/:sellerId/review/store-name
     * Review store name update with field-level decisions
     * Matches registration pattern: POST /admin/sellers/:sellerId/review/store
     */
    @Post(':sellerId/review/store-name')
    async reviewStoreName(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewStoreNameUpdateDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id; // From JWT token
        return await this.sellerAccountChangesService.reviewStoreNameUpdate(
            sellerId,
            adminId,
            dto,
        );
    }

    /**
     * POST /admin/seller-accounts/:sellerId/review/business-details
     * Review business details update with field-level decisions
     * Handles: COMPANY_INFO, PERSON_IN_CHARGE, SELLER_INFO, BUSINESS_TYPE
     * Matches registration pattern: POST /admin/sellers/:sellerId/review/business-details
     */
    @Post(':sellerId/review/business-details')
    async reviewBusinessDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewBusinessDetailsUpdateDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id; // From JWT token
        return await this.sellerAccountChangesService.reviewBusinessDetailsUpdate(
            sellerId,
            adminId,
            dto,
        );
    }

    /**
     * POST /admin/seller-accounts/:sellerId/review/bank-details
     * Review bank details update with field-level decisions
     * Matches registration pattern: POST /admin/sellers/:sellerId/review/bank-details
     */
    @Post(':sellerId/review/bank-details')
    async reviewBankDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewBankDetailsUpdateDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id;
        return await this.sellerAccountChangesService.reviewBankDetailsUpdate(
            sellerId,
            adminId,
            dto,
        );
    }

    /**
     * POST /admin/seller-accounts/:sellerId/review/address-details
     * Review address details update (post-registration pending change)
     * Matches registration pattern: POST /admin/sellers/:sellerId/review/address-details
     */
    @Post(':sellerId/review/address-details')
    async reviewAddressDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewAddressDetailsUpdateDto,
        @Request() req: any,
    ) {
        const adminId = req.user.id;
        return await this.sellerAccountChangesService.reviewAddressDetailsUpdate(
            sellerId,
            adminId,
            dto,
        );
    }
}