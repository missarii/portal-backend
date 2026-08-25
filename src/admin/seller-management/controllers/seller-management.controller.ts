import {
    Controller,
    Get,
    Post,
    Delete,
    Param,
    Query,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { SellerManagementService } from '../services/seller-management.service';
import { AdminJwtAuthGuard } from '../../auth/guards/admin-jwt-auth.guard';
import {
    AdminRolesGuard,
    RequireRoles,
} from '../../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';
import { ListSellersQueryDto } from '../dto/list-sellers.dto';
import {
    ReviewStoreDto,
    ReviewBusinessDetailsDto,
    ReviewBankDetailsDto,
    ReviewAddressDetailsDto,
} from '../dto/review-seller.dto';
import { ReassignSellerDto } from '../dto/claim-seller.dto';

/**
 * Seller Management Controller
 * Admin endpoints for managing and reviewing seller registrations
 */
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/sellers')
export class SellerManagementController {
    constructor(
        private readonly sellerManagementService: SellerManagementService,
    ) { }

    /**
      * List all sellers with filtering and pagination
      * GET /admin/sellers?status=PENDING&search=test&page=1&limit=20&myClaims=true&startDate=2024-01-01&endDate=2024-12-31
      */
    @Get()
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async listSellers(
        @Query() query: ListSellersQueryDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.listSellers(query, req.user.id);
    }

    /**
     * Get admin's active claims
     * GET /admin/sellers/my-claims
     */
    @Get('my-claims')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async getMyClaims(@Request() req: any) {
        return this.sellerManagementService.getAdminClaims(req.user.id);
    }

    /**
     * Get predefined rejection reasons
     * GET /admin/sellers/config/rejection-reasons
     */
    @Get('config/rejection-reasons')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getRejectionReasons() {
        return await this.sellerManagementService.getRejectionReasons();
    }

    /**
     * Get detailed seller information
     * GET /admin/sellers/:sellerId
     * Auto-claims the seller to the viewing admin if status is PENDING or RESUBMITTED
     */
    @Get(':sellerId')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getSellerDetails(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
    ) {
        const isSuperAdmin = req.user.role === AdminRole.SUPER_ADMIN;
        // VIEWER role can only view, not claim - pass null for adminName
        const canClaim = [AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR].includes(req.user.role);
        return this.sellerManagementService.getSellerDetails(
            sellerId,
            req.user.id,
            canClaim ? req.user.fullName : null,
            isSuperAdmin
        );
    }

    /**
     * Get seller status summary
     * GET /admin/sellers/:sellerId/status
     */
    @Get(':sellerId/status')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getSellerStatusSummary(@Param('sellerId') sellerId: string) {
        return this.sellerManagementService.getSellerStatusSummary(sellerId);
    }

    /**
     * Claim a seller for review
     * POST /admin/sellers/:sellerId/claim
     * Sets status to UNDER_REVIEW and locks to the current admin
     */
    @Post(':sellerId/claim')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async claimSeller(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
    ) {
        return this.sellerManagementService.claimSeller(
            sellerId,
            req.user.id,
            req.user.fullName,
        );
    }

    /**
     * Release claim on a seller
     * POST /admin/sellers/:sellerId/release
     * Admin can release their own claim, Super Admin can release any claim
     */
    @Post(':sellerId/release')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async releaseClaim(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
    ) {
        const isSuperAdmin = req.user.role === AdminRole.SUPER_ADMIN;
        return this.sellerManagementService.releaseClaim(
            sellerId,
            req.user.id,
            isSuperAdmin,
        );
    }

    /**
     * Reassign a seller to another admin (Super Admin only)
     * POST /admin/sellers/:sellerId/reassign
     */
    @Post(':sellerId/reassign')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async reassignSeller(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReassignSellerDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.reassignSeller(
            sellerId,
            dto,
            req.user.id,
        );
    }

    /**
     * Send reminder to incomplete sellers
     * POST /admin/sellers/:sellerId/send-reminder
     */
    @Post(':sellerId/send-reminder')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async sendReminder(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
    ) {
        return this.sellerManagementService.sendReminder(
            sellerId,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Delete incomplete seller
     * DELETE /admin/sellers/:sellerId
     */
    @Delete(':sellerId')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
    async deleteSeller(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
    ) {
        return this.sellerManagementService.deleteSeller(
            sellerId,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Review store details
     * POST /admin/sellers/:sellerId/review/store
     */
    @Post(':sellerId/review/store')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async reviewStore(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewStoreDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.reviewStore(
            sellerId,
            dto,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Review business details
     * POST /admin/sellers/:sellerId/review/business-details
     */
    @Post(':sellerId/review/business-details')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async reviewBusinessDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewBusinessDetailsDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.reviewBusinessDetails(
            sellerId,
            dto,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Review bank details
     * POST /admin/sellers/:sellerId/review/bank-details
     */
    @Post(':sellerId/review/bank-details')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async reviewBankDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewBankDetailsDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.reviewBankDetails(
            sellerId,
            dto,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Review address details (business, warehouse, return addresses)
     * POST /admin/sellers/:sellerId/review/address-details
     */
    @Post(':sellerId/review/address-details')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async reviewAddressDetails(
        @Param('sellerId') sellerId: string,
        @Body() dto: ReviewAddressDetailsDto,
        @Request() req: any,
    ) {
        return this.sellerManagementService.reviewAddressDetails(
            sellerId,
            dto,
            req.user.adminId,
            req.user.id,
        );
    }

    /**
     * Reset seller to signup state (for testing purposes)
     * POST /admin/sellers/:sellerId/reset-to-signup?clearData=true
     * Resets all review statuses, clears admin data, and optionally clears submitted details
     */
    @Post(':sellerId/reset-to-signup')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
    async resetSellerToSignupState(
        @Param('sellerId') sellerId: string,
        @Query('clearData') clearData: string = 'true',
        @Request() req: any,
    ) {
        const clearSubmittedData = clearData !== 'false'; // Default to true, only false if explicitly set to 'false'
        return this.sellerManagementService.resetSellerToSignupState(
            sellerId,
            req.user.adminId,
            req.user.id,
            clearSubmittedData,
        );
    }
}
