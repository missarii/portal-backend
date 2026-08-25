import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateBrandDto } from '../dto/create-brand.dto';
import { Brand } from '@prisma/client';

@Injectable()
export class BrandService {
    constructor(private readonly prisma: PrismaService) { }

    async createBrand(createBrandDto: CreateBrandDto): Promise<Brand> {
        return this.prisma.brand.create({
            data: {
                ...createBrandDto,
            },
        });
    }
}