import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { AdminJwtAuthGuard } from '../../auth/guards/admin-jwt-auth.guard';
import { AdminRolesGuard, RequireRoles } from '../../auth/guards/admin-roles.guard';
import { AdminRole } from '@prisma/client';
import { BrandService } from '../services/brand.service';
import { CreateBrandDto } from '../dto/create-brand.dto';

@UseGuards(AdminJwtAuthGuard, AdminRolesGuard)
@Controller('admin/master-data/brands')
export class BrandController {
    constructor(private readonly brandService: BrandService) { }

    @Post()
    @RequireRoles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
    async createBrand(@Body() createBrandDto: CreateBrandDto) {
        const brand = await this.brandService.createBrand(createBrandDto);
        return {
            message: 'Brand created successfully',
            data: brand,
        };
    }
}