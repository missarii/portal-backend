import { Controller, Get, Post, Put, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { RejectionReasonsService } from './rejection-reasons.service';
import { AdminJwtAuthGuard } from '../auth/guards/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireRoles } from '../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';

@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/sellers/config/rejection-reasons')
export class RejectionReasonsController {
    constructor(private svc: RejectionReasonsService) { }

    @Get()
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN, AdminRole.MODERATOR, AdminRole.VIEWER)
    async list(@Request() req: any) {
        const section = req.query.section as string;
        const fieldName = req.query.fieldName as string | undefined;
        return this.svc.list(section, fieldName);
    }

    @Post()
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async create(@Body() body: any, @Request() req: any) {
        return this.svc.create({ ...body, createdByAdminId: req.user.id });
    }

    @Put(':id')
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async update(@Param('id') id: string, @Body() body: any) {
        return this.svc.update(id, body);
    }

    @Delete(':id')
    @RequireRoles(AdminRole.SUPER_ADMIN)
    async delete(@Param('id') id: string) {
        return this.svc.delete(id);
    }
}
