import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductStatus } from '@prisma/client';

@Injectable()
export class ProductIdResolver {
    constructor(private readonly prisma: PrismaService) {}

    async resolveToInternalId(rawProductId: string): Promise<string> {
        const product = await this.prisma.product.findFirst({
            where: { OR: [{ id: rawProductId }, { productId: rawProductId }] },
            select: { id: true },
        });
        if (!product) throw new NotFoundException('Product not found');
        return product.id;
    }

    async resolveAvailableProductId(rawProductId: string): Promise<string> {
        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ id: rawProductId }, { productId: rawProductId }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            select: { id: true },
        });
        if (!product) throw new NotFoundException('Product not found');
        return product.id;
    }
}
