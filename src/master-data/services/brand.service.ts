import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Brand } from '@prisma/client';

@Injectable()
export class BrandService {
    constructor(private readonly prisma: PrismaService) { }

    /**
     * Get all active brands
     * @returns List of all active brands ordered by name
     */
    async getAllBrands(): Promise<Brand[]> {
        const brands = await this.prisma.brand.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });

        const genericIndex = brands.findIndex((b) => b.name === 'Generic');
        if (genericIndex > 0) {
            brands.unshift(brands.splice(genericIndex, 1)[0]);
        }

        return brands;
    }

    /**
     * Get a brand by its ID
     * @param id The ID of the brand
     * @returns The brand object
     * @throws NotFoundException if the brand is not found
     */
    async getBrandById(id: string): Promise<Brand> {
        const brand = await this.prisma.brand.findUnique({
            where: { id },
        });

        if (!brand) {
            throw new NotFoundException(`Brand with ID ${id} not found`);
        }

        return brand;
    }
}