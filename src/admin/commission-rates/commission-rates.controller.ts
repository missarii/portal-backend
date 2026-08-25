import {
    Controller,
    Patch,
    Get,
    Param,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { AdminCommissionRatesService } from './commission-rates.service';
import { AdminJwtAuthGuard } from '../auth/guards/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireRoles } from '../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';
import { UpdateCommissionRateDto } from './dto/update-commission-rate.dto';

/**
 * PATCH /admin/commission-rates/:categoryId         Set/update rate for an L3 category
 * GET   /admin/commission-rates/:categoryId/history  Full rate change audit trail
 */
@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/commission-rates')
export class AdminCommissionRatesController {
    constructor(private readonly svc: AdminCommissionRatesService) {}

    @Patch(':categoryId')
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
    @HttpCode(HttpStatus.OK)
    setRate(
        @Param('categoryId') categoryId: string,
        @Body() dto: UpdateCommissionRateDto,
        @Request() req: any,
    ) {
        return this.svc.setRate(categoryId, dto, req.user.id);
    }

    @Get(':categoryId/history')
    @RequireRoles(
        AdminRole.SUPER_ADMIN,
        AdminRole.ADMIN,
        AdminRole.MODERATOR,
        AdminRole.VIEWER,
    )
    getHistory(@Param('categoryId') categoryId: string) {
        return this.svc.getHistory(categoryId);
    }
}
