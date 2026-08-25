import {
    Controller,
    Get,
    Post,
    Param,
    Query,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { ProductManagementService } from './services/product-management.service';
import { AdminJwtAuthGuard } from '../auth/guards/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireRoles } from '../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';
import { ListProductsQueryDto } from './dto/list-products.dto';
import { ReviewProductDto, RejectForViolationDto } from './dto/review-product.dto';

/**
 * Admin Product Management Controller
 *
 * GET    /admin/products                              List products (review queue)
 * GET    /admin/products/counts                       Tab badge counts per status
 * GET    /admin/products/:productId                   Full product detail (auto-claims PENDING)
 * GET    /admin/products/:productId/history           Product change history
 * POST   /admin/products/:productId/claim             Claim product → UNDER_REVIEW
 * POST   /admin/products/:productId/release           Release claim → PENDING
 * POST   /admin/products/:productId/review            Submit field-level review → APPROVED/REJECTED
 * POST   /admin/products/:productId/reject-violation  Reject for policy violation → VIOLATION
 */
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/products')
export class ProductManagementController {
    constructor(private readonly svc: ProductManagementService) { }

    /**
     * List products in the review queue with filters and pagination.
     * GET /admin/products
     * GET /admin/products?status=PENDING&productType=SINGLE&search=Samsung&page=1&limit=10
     * GET /admin/products?resubmitted=true
     * GET /admin/products?myClaims=true
     */
    @Get()
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async listProducts(@Query() query: ListProductsQueryDto, @Request() req: any) {
        return this.svc.listProducts(query, req.user.id);
    }

    /**
     * Get per-status counts for tab badges.
     * GET /admin/products/counts
     */
    @Get('counts')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getStatusCounts(@Request() req: any) {
        return this.svc.getStatusCounts(req.user.id);
    }

    /**
     * Get full product detail for review.
     * Auto-claims the product if status is PENDING (and requester has MOD+ role).
     * GET /admin/products/:productId
     */
    @Get(':productId')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getProductDetail(@Param('productId') productId: string, @Request() req: any) {
        const canClaim = [
            AdminRole.SUPER_ADMIN,
            AdminRole.ADMIN,
            AdminRole.MODERATOR,
        ].includes(req.user.role);
        return this.svc.getProductDetail(productId, req.user.id, canClaim);
    }

    /**
     * Get product version history (Created → Submitted → Approved → Rejected → etc.)
     * GET /admin/products/:productId/history
     */
    @Get(':productId/history')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async getProductHistory(@Param('productId') productId: string) {
        return this.svc.getProductHistory(productId);
    }

    /**
     * Claim a product for review (sets status → UNDER_REVIEW).
     * POST /admin/products/:productId/claim
     */
    @Post(':productId/claim')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async claimProduct(@Param('productId') productId: string, @Request() req: any) {
        return this.svc.claimProduct(productId, req.user.id);
    }

    /**
     * Release claim on a product (sets status → PENDING, clears claimedBy).
     * Admin can only release their own claim; SUPER_ADMIN can release any.
     * POST /admin/products/:productId/release
     */
    @Post(':productId/release')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async releaseProduct(@Param('productId') productId: string, @Request() req: any) {
        const isSuperAdmin = req.user.role === AdminRole.SUPER_ADMIN;
        return this.svc.releaseProduct(productId, req.user.id, isSuperAdmin);
    }

    /**
     * Submit field-level review decisions.
     * Determines APPROVED or REJECTED automatically:
     *   - Any single field REJECTED → product REJECTED
     *   - All fields APPROVED → product APPROVED
     *
     * For brand APPROVED when isBrandPending=true → creates brand in brands table.
     * For title with editedValue → overwrites product title.
     *
     * POST /admin/products/:productId/review
     */
    @Post(':productId/review')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async reviewProduct(
        @Param('productId') productId: string,
        @Body() dto: ReviewProductDto,
        @Request() req: any,
    ) {
        return this.svc.reviewProduct(productId, dto, req.user.id);
    }

    /**
     * Reject a product for policy/legal violation.
     * Bypasses field-level review — directly sets status → VIOLATION.
     * Can be triggered from any review state.
     *
     * POST /admin/products/:productId/reject-violation
     */
    @Post(':productId/reject-violation')
    @HttpCode(HttpStatus.OK)
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR)
    async rejectForViolation(
        @Param('productId') productId: string,
        @Body() dto: RejectForViolationDto,
        @Request() req: any,
    ) {
        return this.svc.rejectForViolation(productId, dto, req.user.id);
    }
}
