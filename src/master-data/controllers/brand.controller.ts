import { Controller, Get, Param, Query } from '@nestjs/common';
import { BrandService } from '../services/brand.service';

@Controller('brands')
export class BrandController {
    constructor(private readonly brandService: BrandService) { }

    /**
     * GET /brands
     * Get all active brands
     */
    @Get()
    async getAllBrands() {
        const brands = await this.brandService.getAllBrands();
        return {
            message: 'Brands retrieved successfully',
            data: brands,
        };
    }

    /**
     * GET /brands/:id
     * Get a brand by its ID
     * @param id The ID of the brand
     */
    @Get(':id')
    async getBrandById(@Param('id') id: string) {
        const brand = await this.brandService.getBrandById(id);
        return {
            message: 'Brand retrieved successfully',
            data: brand,
        };
    }
}