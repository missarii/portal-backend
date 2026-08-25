import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { WISHLIST_PRODUCT_INCLUDE } from './wishlist-item.mapper';

@Injectable()
export class WishlistRepository {
    constructor(private readonly prisma: PrismaService) {}

    findProductIdsByUserId(userId: string) {
        return this.prisma.wishlistItem.findMany({
            where: { wishlist: { userId } },
            select: { productId: true },
        });
    }

    countByUserId(userId: string) {
        return this.prisma.wishlistItem.count({
            where: { wishlist: { userId } },
        });
    }

    countAvailableByUserId(userId: string) {
        return this.prisma.wishlistItem.count({
            where: {
                wishlist: { userId },
                product: { status: ProductStatus.APPROVED, availability: true, seller: { store: { isHolidayMode: false } } },
            },
        });
    }

    async addItemTransactional(userId: string, productId: string) {
        try {
            return await this.prisma.$transaction(async (tx) => {
                const wishlist = await tx.wishlist.upsert({
                    where: { userId },
                    create: { userId },
                    update: {},
                });

                return tx.wishlistItem.create({
                    data: { wishlistId: wishlist.id, productId },
                });
            });
        } catch (e: any) {
            if (e?.code === 'P2002') throw new ConflictException('Product already in wishlist');
            throw e;
        }
    }

    findItemIdByUserAndProduct(userId: string, productId: string) {
        return this.prisma.wishlistItem.findFirst({
            where: {
                wishlist: { userId },
                OR: [{ productId }, { product: { productId } }],
            },
            select: { id: true, productId: true },
        });
    }

    deleteItem(itemId: string) {
        return this.prisma.wishlistItem.delete({ where: { id: itemId } });
    }

    findPaginatedItems(where: Prisma.WishlistItemWhereInput, page: number, limit: number) {
        return this.prisma.wishlistItem.findMany({
            where,
            include: { product: { include: WISHLIST_PRODUCT_INCLUDE } },
            orderBy: { addedAt: 'desc' },
            skip: (page - 1) * limit,
            take: limit,
        });
    }

    countItems(where: Prisma.WishlistItemWhereInput) {
        return this.prisma.wishlistItem.count({ where });
    }
}
