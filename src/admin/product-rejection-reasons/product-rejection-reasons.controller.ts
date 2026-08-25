import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ProductRejectionReasonsService } from './product-rejection-reasons.service';
import { AdminJwtAuthGuard } from '../auth/guards/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireRoles } from '../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';

/**
 * Product Rejection Reasons Controller
 * Admin endpoints for managing product review rejection reasons
 * GET  /admin/products/config/rejection-reasons          - list all (grouped by section → fieldName)
 * POST /admin/products/config/rejection-reasons          - create a new reason (SUPER_ADMIN only)
 * PUT  /admin/products/config/rejection-reasons/:id      - update a reason (SUPER_ADMIN only)
 * DELETE /admin/products/config/rejection-reasons/:id    - delete a reason (SUPER_ADMIN only)
 */
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/products/config/rejection-reasons')
export class ProductRejectionReasonsController {
    constructor(private readonly svc: ProductRejectionReasonsService) { }

    /**
     * List product rejection reasons grouped by section and fieldName
     * GET /admin/products/config/rejection-reasons
     * GET /admin/products/config/rejection-reasons?section=IMAGE
     * GET /admin/products/config/rejection-reasons?section=IMAGE&fieldName=images
     */
    @Get()
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async list(
        @Query('section') section?: string,
        @Query('fieldName') fieldName?: string,
    ) {
        return this.svc.list(section, fieldName);
    }

    /**
     * Create a new product rejection reason
     * POST /admin/products/config/rejection-reasons
     */
    @Post()
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async create(@Body() body: any, @Request() req: any) {
        return this.svc.create({ ...body, createdByAdminId: req.user.id });
    }

    /**
     * Update a product rejection reason
     * PUT /admin/products/config/rejection-reasons/:id
     */
    @Put(':id')
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async update(@Param('id') id: string, @Body() body: any) {
        return this.svc.update(id, body);
    }

    /**
     * Delete a product rejection reason
     * DELETE /admin/products/config/rejection-reasons/:id
     */
    @Delete(':id')
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async delete(@Param('id') id: string) {
        return this.svc.delete(id);
    }
}
