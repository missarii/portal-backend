import { Injectable } from '@nestjs/common';
import { ProductType } from '@prisma/client';
import { mapToListItem } from '../../marketplace/helpers/product.helpers';

const mediaFileSelect = { select: { s3Url: true, thumbnailUrl: true } } as const;

/** Lighter than PRODUCT_LIST_INCLUDE — caps image/option depth for wishlist page performance. */
export const WISHLIST_PRODUCT_INCLUDE = {
    singleProduct: {
        select: {
            id: true,
            price: true,
            offerPrice: true,
            hasOfferPrice: true,
            offerValidFrom: true,
            offerValidTo: true,
            stock: true,
            hasPurchaseLimit: true,
            purchaseLimit: true,
        },
    },
    variableProduct: {
        include: {
            variants: {
                where: { isEnabled: true },
                orderBy: { price: 'asc' as const },
                take: 1,
                select: {
                    id: true,
                    price: true,
                    offerPrice: true,
                    offerValidFrom: true,
                    offerValidTo: true,
                    level1OptionId: true,
                    level2OptionId: true,
                    level3OptionId: true,
                },
            },
            variantLevels: {
                where: { hasImages: true },
                take: 1,
                include: {
                    options: {
                        orderBy: { sortOrder: 'asc' as const },
                        take: 1,
                        include: {
                            images: {
                                orderBy: { sortOrder: 'asc' as const },
                                take: 3,
                                include: { mediaFile: mediaFileSelect },
                            },
                        },
                    },
                },
            },
        },
    },
    wholesaleSingleProduct: {
        select: {
            priceTiers: true,
            discountType: true,
            minimumOrderQuantity: true,
            stock: true,
        },
    },
    wholesaleVariableProduct: {
        include: {
            variantLevels: {
                where: { hasImages: true },
                take: 1,
                include: {
                    options: {
                        orderBy: { sortOrder: 'asc' as const },
                        take: 1,
                        include: {
                            images: {
                                orderBy: { sortOrder: 'asc' as const },
                                take: 3,
                                include: { mediaFile: mediaFileSelect },
                            },
                        },
                    },
                },
            },
        },
    },
    images: {
        orderBy: { sortOrder: 'asc' as const },
        take: 3,
        include: { mediaFile: mediaFileSelect },
    },
    categoryLevel3: {
        select: {
            id: true,
            name: true,
            parent: {
                select: {
                    id: true,
                    name: true,
                    parent: { select: { id: true, name: true } },
                },
            },
        },
    },
    brand: { select: { id: true, name: true } },
    seller: {
        select: {
            id: true,
            partnerId: true,
            createdAt: true,
            store: {
                select: {
                    storeId: true,
                    storeName: true,
                    description: true,
                    logo: true,
                    banner: true,
                    isHolidayMode: true,
                    holidayModeEndDate: true,
                },
            },
        },
    },
} as const;

@Injectable()
export class WishlistItemMapper {
    toListItem(product: any) {
        return {
            ...mapToListItem(product),
            ...this.resolveStockAndLimits(product),
            isWishlisted: true,
        };
    }

    private resolveStockAndLimits(product: any): {
        stock: number | null;
        hasPurchaseLimit: boolean | null;
        purchaseLimit: number | null;
        minimumOrderQuantity: number | null;
    } {
        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                return {
                    stock: sp?.stock ?? null,
                    hasPurchaseLimit: sp?.hasPurchaseLimit ?? null,
                    purchaseLimit: sp?.hasPurchaseLimit ? (sp?.purchaseLimit ?? null) : null,
                    minimumOrderQuantity: null,
                };
            }
            case ProductType.WHOLESALE_SINGLE: {
                const wsp = product.wholesaleSingleProduct;
                return {
                    stock: wsp?.stock ?? null,
                    hasPurchaseLimit: null,
                    purchaseLimit: null,
                    minimumOrderQuantity: wsp?.minimumOrderQuantity ?? null,
                };
            }
            default:
                return { stock: null, hasPurchaseLimit: null, purchaseLimit: null, minimumOrderQuantity: null };
        }
    }
}
