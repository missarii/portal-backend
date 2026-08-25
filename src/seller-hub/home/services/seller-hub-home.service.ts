import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { OrderStatus, ProductStatus } from '@prisma/client';
import { PRODUCT_LIST_INCLUDE, getPrimaryImage, getDisplayPrice, getOfferPrice } from '../../../marketplace/helpers/product.helpers';

const HOME_PRODUCTS_INCLUDE = {
    singleProduct: PRODUCT_LIST_INCLUDE.singleProduct,
    variableProduct: PRODUCT_LIST_INCLUDE.variableProduct,
    wholesaleSingleProduct: PRODUCT_LIST_INCLUDE.wholesaleSingleProduct,
    wholesaleVariableProduct: PRODUCT_LIST_INCLUDE.wholesaleVariableProduct,
    images: PRODUCT_LIST_INCLUDE.images,
} as const;

@Injectable()
export class SellerHubHomeService {
    constructor(private readonly prisma: PrismaService) {}

    async getHomeData(sellerId: string, isRegistrationComplete: boolean) {
        if (!isRegistrationComplete) {
            throw new ForbiddenException('Complete your registration before accessing the Seller Hub.');
        }

        const [store, products, orderSummary, totalProducts, productViewsResult] = await Promise.all([
            this.prisma.store.findFirst({
                where: { sellerId },
                select: {
                    storeName: true,
                    isHolidayMode: true,
                    holidayModeStartDate: true,
                    holidayModeEndDate: true,
                    viewCount: true,
                },
            }),
            this.prisma.product.findMany({
                where: {
                    sellerId,
                    status: { in: [ProductStatus.APPROVED, ProductStatus.PENDING, ProductStatus.UNDER_REVIEW] },
                    availability: true,
                },
                include: HOME_PRODUCTS_INCLUDE,
                orderBy: { createdAt: 'desc' },
                take: 4,
            }),

            this.prisma.order.groupBy({
                by: ['status'],
                where: {
                    sellerId,
                    status: { in: [OrderStatus.PENDING, OrderStatus.PROCESSING, OrderStatus.READY_TO_SHIP] },
                },
                _count: { status: true },
            }),

            this.prisma.product.count({
                where: {
                    sellerId,
                    status: ProductStatus.APPROVED,
                    availability: true,
                },
            }),

            this.prisma.product.aggregate({
                where: {
                    sellerId,
                    status: ProductStatus.APPROVED,
                    availability: true,
                },
                _sum: { viewCount: true },
            }),
        ]);

        const summaryMap = new Map<OrderStatus, number>();
        for (const row of orderSummary) {
            summaryMap.set(row.status, row._count.status);
        }

        const now = new Date();

        return {
            store: store
                ? {
                      name: store.storeName ?? null,
                      isHolidayMode: store.isHolidayMode,
                      holidayModeStart: store.holidayModeStartDate ?? null,
                      holidayModeEnd: store.holidayModeEndDate ?? null,
                  }
                : null,
            products: products.map((p) => {
                const primaryImage = getPrimaryImage(p);
                const displayPrice = getDisplayPrice(p);
                const offerPrice = getOfferPrice(p, now);
                const discountPercentage =
                    offerPrice && displayPrice > 0
                        ? Math.round(((displayPrice - offerPrice) / displayPrice) * 100)
                        : null;

                return {
                    id: p.id,
                    productId: p.productId,
                    productType: p.productType,
                    title: p.title,
                    status: p.status,
                    availability: p.availability,
                    thumbnail: primaryImage?.thumbnailUrl ?? primaryImage?.url ?? null,
                    price: displayPrice,
                    offerPrice: offerPrice ?? null,
                    discountPercentage,
                };
            }),
            orderSummary: {
                pending: summaryMap.get(OrderStatus.PENDING) ?? 0,
                processing: summaryMap.get(OrderStatus.PROCESSING) ?? 0,
                readyToShip: summaryMap.get(OrderStatus.READY_TO_SHIP) ?? 0,
            },
            insights: {
                totalProducts,
                storeViews: store?.viewCount ?? 0,
                productViews: productViewsResult._sum.viewCount ?? 0,
            },
        };
    }
}
