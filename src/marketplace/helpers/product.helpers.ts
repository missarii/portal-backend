import { ProductType, WholesaleDiscountType } from '@prisma/client';
import { isOfferActive } from './offer.helpers';

// ─── Prisma include for product list cards ────────────────────────────────────
// Shared by MarketplaceService and HomeService.

export const PRODUCT_LIST_INCLUDE = {
    singleProduct: {
        select: {
            id: true,
            price: true,
            offerPrice: true,
            hasOfferPrice: true,
            offerValidFrom: true,
            offerValidTo: true,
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
                        include: {
                            images: {
                                orderBy: { sortOrder: 'asc' as const },
                                include: {
                                    mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    wholesaleSingleProduct: {
        select: { priceTiers: true, discountType: true },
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
                                include: {
                                    mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
                                },
                            },
                        },
                    },
                },
            },
        },
    },
    images: {
        orderBy: { sortOrder: 'asc' as const },
        include: {
            mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
        },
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

// ─── Pure mapping helpers ─────────────────────────────────────────────────────

export function getPrimaryImage(
    product: any,
): { url: string; thumbnailUrl: string | null } | null {
    if (product.images?.length > 0) {
        const img = product.images.find((i: any) => i.isPrimary) ?? product.images[0];
        const mf = img?.mediaFile;
        if (mf) return { url: mf.s3Url, thumbnailUrl: mf.thumbnailUrl ?? null };
    }
    const variantProduct = product.variableProduct ?? product.wholesaleVariableProduct;
    if (variantProduct?.variantLevels?.length > 0) {
        for (const level of variantProduct.variantLevels) {
            for (const opt of level.options ?? []) {
                if (opt.images?.length > 0) {
                    const img = opt.images.find((i: any) => i.isPrimary) ?? opt.images[0];
                    const mf = img?.mediaFile;
                    if (mf) return { url: mf.s3Url, thumbnailUrl: mf.thumbnailUrl ?? null };
                }
            }
        }
    }
    return null;
}

export function mapToListItem(product: any) {
    const now = new Date();
    const primaryImage = getPrimaryImage(product);
    return {
        id: product.id,
        productId: product.productId,
        productType: product.productType,
        title: product.title,
        slug: product.slug,
        condition: product.condition,
        displayPrice: getDisplayPrice(product),
        offerPrice: getOfferPrice(product, now),
        currency: 'LKR',
        availability: product.availability,
        primaryImage: primaryImage?.url ?? null,
        thumbnailImage: primaryImage?.thumbnailUrl ?? null,
        images: getCardImages(product),
        category: mapCategory(product.categoryLevel3),
        brand: product.brand ? { id: product.brand.id, name: product.brand.name } : null,
        seller: product.seller?.store
            ? {
                  id: product.seller.id,
                  partnerId: product.seller.partnerId,
                  storeName: product.seller.store.storeName ?? null,
                  storeId: product.seller.store.storeId,
                  description: product.seller.store.description ?? null,
                  logo: product.seller.store.logo ?? null,
                  banner: product.seller.store.banner ?? null,
                  isHolidayMode: product.seller.store.isHolidayMode,
                  holidayModeEndDate: product.seller.store.holidayModeEndDate ?? null,
                  joinedAt: product.seller.createdAt,
              }
            : null,
        publishedAt: product.publishedAt,
    };
}

function toImageShape(img: any) {
    return {
        url: img.mediaFile.s3Url as string,
        thumbnailUrl: (img.mediaFile.thumbnailUrl ?? null) as string | null,
        isPrimary: img.isPrimary as boolean,
        sortOrder: img.sortOrder as number,
    };
}

export function getCardImages(
    product: any,
): Array<{ url: string; thumbnailUrl: string | null; isPrimary: boolean; sortOrder: number }> {
    // SINGLE / WHOLESALE_SINGLE (and VARIABLE fallback when no image-bearing level):
    // use product-level images ordered by sortOrder.
    if (product.images?.length > 0) {
        return product.images.map(toImageShape);
    }

    // VARIABLE: images of the image-bearing level's option that belongs to the
    // cheapest enabled variant. Falls back to the first option if no match found.
    if (product.variableProduct) {
        const vp = product.variableProduct;
        const cheapestVariant = vp.variants?.[0] ?? null;
        const imageBearingLevel = vp.variantLevels?.[0] ?? null;
        const options: any[] = imageBearingLevel?.options ?? [];

        if (options.length > 0) {
            let matchedOption = cheapestVariant
                ? (options.find(
                      (opt: any) =>
                          opt.id === cheapestVariant.level1OptionId ||
                          opt.id === cheapestVariant.level2OptionId ||
                          opt.id === cheapestVariant.level3OptionId,
                  ) ?? options[0])
                : options[0];

            return (matchedOption.images ?? []).map(toImageShape);
        }
    }

    // WHOLESALE_VARIABLE: images of the first option of the image-bearing level.
    if (product.wholesaleVariableProduct) {
        const wvp = product.wholesaleVariableProduct;
        const firstOption = wvp.variantLevels?.[0]?.options?.[0] ?? null;
        return (firstOption?.images ?? []).map(toImageShape);
    }

    return [];
}

export function getDisplayPrice(product: any): number {
    switch (product.productType as ProductType) {
        case ProductType.SINGLE:
            return product.singleProduct ? Number(product.singleProduct.price) : 0;

        case ProductType.VARIABLE: {
            const vp = product.variableProduct;
            if (!vp) return 0;
            if (vp.variants?.length > 0) return Number(vp.variants[0].price);
            return Number(vp.defaultPrice ?? 0);
        }

        case ProductType.WHOLESALE_SINGLE: {
            const wsp = product.wholesaleSingleProduct;
            return wsp ? extractWholesaleUnitPrice(wsp.priceTiers, wsp.discountType) : 0;
        }

        case ProductType.WHOLESALE_VARIABLE: {
            const wvp = product.wholesaleVariableProduct;
            return wvp ? extractWholesaleUnitPrice(wvp.priceTiers, wvp.discountType) : 0;
        }

        default:
            return 0;
    }
}

export function getOfferPrice(product: any, now = new Date()): number | null {
    switch (product.productType as ProductType) {
        case ProductType.SINGLE: {
            const sp = product.singleProduct;
            if (!sp?.hasOfferPrice || sp.offerPrice == null) return null;
            if (!isOfferActive(sp.offerValidFrom ?? null, sp.offerValidTo ?? null, now)) return null;
            return Number(sp.offerPrice);
        }

        case ProductType.VARIABLE: {
            const vp = product.variableProduct;
            const withOffer = (vp?.variants ?? []).find(
                (v: any) =>
                    v.offerPrice != null &&
                    isOfferActive(v.offerValidFrom ?? null, v.offerValidTo ?? null, now),
            );
            return withOffer ? Number(withOffer.offerPrice) : null;
        }

        default:
            return null;
    }
}


export function mapCategory(categoryLevel3: any) {
    if (!categoryLevel3) return { level1: null, level2: null, level3: null };
    return {
        level1: categoryLevel3.parent?.parent
            ? { id: categoryLevel3.parent.parent.id, name: categoryLevel3.parent.parent.name }
            : null,
        level2: categoryLevel3.parent
            ? { id: categoryLevel3.parent.id, name: categoryLevel3.parent.name }
            : null,
        level3: { id: categoryLevel3.id, name: categoryLevel3.name },
    };
}

export function resolveVideoUrl(
    videoType: string | null,
    youtubeUrl: string | null,
    uploadedUrl: string | null | undefined,
): string | null {
    if (!videoType) return null;
    if (videoType === 'YOUTUBE') return youtubeUrl ?? null;
    if (videoType === 'UPLOAD') return uploadedUrl ?? null;
    return null;
}

export const CARTON_DISCOUNT_TYPES: WholesaleDiscountType[] = [
    WholesaleDiscountType.CARTON_FIXED_PRICE,
    WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT,
    WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE,
];

// Returns the lowest effective price for a card display.
// Unit-based types → lowest finalUnitPrice ?? unitPrice across tiers.
// Carton-based types → lowest finalCartonPrice ?? cartonPrice across tiers
//   (carton price is what the buyer actually commits to per carton, not the derived per-unit back-calc).
export function extractWholesaleUnitPrice(priceTiers: any, discountType: string): number {
    const tiers = Array.isArray(priceTiers) ? priceTiers : [];
    if (tiers.length === 0) return 0;
    const isCarton = (CARTON_DISCOUNT_TYPES as string[]).includes(discountType);
    const prices = tiers
        .map((t: any) =>
            Number(isCarton
                ? (t.finalCartonPrice ?? t.cartonPrice ?? 0)
                : (t.finalUnitPrice ?? t.unitPrice ?? 0)),
        )
        .filter((p: number) => p > 0);
    return prices.length > 0 ? Math.min(...prices) : 0;
}
