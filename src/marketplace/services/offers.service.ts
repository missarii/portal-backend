import { Injectable } from '@nestjs/common';
import { ProductStatus, ProductType, WholesaleDiscountType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
    PRODUCT_LIST_INCLUDE,
    mapToListItem,
    getDisplayPrice,
    getOfferPrice,
    CARTON_DISCOUNT_TYPES,
} from '../helpers/product.helpers';
import { isOfferActive } from '../helpers/offer.helpers';
import { OfferCleanupService } from './offer-cleanup.service';

const WHOLESALE_DISCOUNT_TYPES = [
    WholesaleDiscountType.DISCOUNT_AMOUNT,
    WholesaleDiscountType.DISCOUNT_PERCENTAGE,
    WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT,
    WholesaleDiscountType.CARTON_DISCOUNT_PERCENTAGE,
] as WholesaleDiscountType[];


@Injectable()
export class OffersService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly offerCleanup: OfferCleanupService,
    ) {}

    // ─── Shop By Budget ───────────────────────────────────────────────────────

    async getShopByBudget(
        search: string | undefined,
        minPrice: number | undefined,
        maxPrice: number | undefined,
        page: number,
        limit: number,
    ) {
        const now = new Date();
        const priceFilter: any = {};
        if (minPrice !== undefined) priceFilter.gte = minPrice;
        if (maxPrice !== undefined) priceFilter.lte = maxPrice;
        const hasPriceFilter = Object.keys(priceFilter).length > 0;

        const searchCondition = this.buildSearchCondition(search);

        // Offer validity date guards — reused in both SINGLE and VARIABLE branches.
        const offerActiveGuard = [
            { OR: [{ offerValidFrom: null }, { offerValidFrom: { lte: now } }] },
            { OR: [{ offerValidTo: null }, { offerValidTo: { gte: now } }] },
        ];

        // Filter by EFFECTIVE price: offerPrice when the offer is currently active,
        // otherwise base price. Since offerPrice is always a discount (< price), checking
        // base price in range is sufficient — effective price can only be equal or lower.
        // Expired offers are excluded by the date guards so they never cause false positives.
        const retailOrConditions = hasPriceFilter
            ? [
                  {
                      productType: ProductType.SINGLE,
                      singleProduct: {
                          OR: [
                              { price: priceFilter },
                              {
                                  hasOfferPrice: true,
                                  offerPrice: priceFilter,
                                  AND: offerActiveGuard,
                              },
                          ],
                      },
                  },
                  {
                      productType: ProductType.VARIABLE,
                      variableProduct: {
                          variants: {
                              some: {
                                  isEnabled: true,
                                  OR: [
                                      { price: priceFilter },
                                      { offerPrice: priceFilter, AND: offerActiveGuard },
                                  ],
                              },
                          },
                      },
                  },
              ]
            : [{ productType: ProductType.SINGLE }, { productType: ProductType.VARIABLE }];

        const [retailProducts, wholesaleProducts] = await Promise.all([
            this.prisma.product.findMany({
                where: {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    ...searchCondition,
                    OR: retailOrConditions,
                },
                include: PRODUCT_LIST_INCLUDE,
            }),
            this.prisma.product.findMany({
                where: {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    ...searchCondition,
                    productType: {
                        in: [ProductType.WHOLESALE_SINGLE, ProductType.WHOLESALE_VARIABLE],
                    },
                },
                include: PRODUCT_LIST_INCLUDE,
            }),
        ]);

        // Filter wholesale: include if any tier's effective card price is in range.
        // Carton-based types compare against carton price; unit-based against unit price.
        const filteredWholesale = wholesaleProducts.filter(p => {
            if (!hasPriceFilter) return true;
            const typeProduct = (p as any).wholesaleSingleProduct ?? (p as any).wholesaleVariableProduct;
            if (!typeProduct) return false;
            const tiers: any[] = Array.isArray(typeProduct.priceTiers) ? typeProduct.priceTiers : [];
            const isCarton = CARTON_DISCOUNT_TYPES.includes(typeProduct.discountType);
            return tiers.some(tier => {
                const price = Number(
                    isCarton
                        ? (tier.finalCartonPrice ?? tier.cartonPrice ?? 0)
                        : (tier.finalUnitPrice ?? tier.unitPrice ?? 0),
                );
                if (minPrice !== undefined && price < minPrice) return false;
                if (maxPrice !== undefined && price > maxPrice) return false;
                return true;
            });
        });

        await this.offerCleanup.runForList([...retailProducts, ...filteredWholesale]);

        const all = [...retailProducts, ...filteredWholesale];
        all.sort((a, b) => getDisplayPrice(a) - getDisplayPrice(b));

        return this.paginate(all, page, limit, p => mapToListItem(p));
    }

    // ─── Shop By Discount ─────────────────────────────────────────────────────

    async getShopByDiscount(
        search: string | undefined,
        from: number,
        to: number | undefined,
        page: number,
        limit: number,
    ) {
        const now = new Date();
        const discountFilter: any = { gte: from };
        if (to !== undefined) discountFilter.lte = to;

        const searchCondition = this.buildSearchCondition(search);

        const [retailProducts, wholesaleProducts] = await Promise.all([
            this.prisma.product.findMany({
                where: {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    ...searchCondition,
                    OR: [
                        {
                            productType: ProductType.SINGLE,
                            singleProduct: {
                                hasOfferPrice: true,
                                discountPercentage: discountFilter,
                                AND: [
                                    {
                                        OR: [
                                            { offerValidFrom: null },
                                            { offerValidFrom: { lte: now } },
                                        ],
                                    },
                                    {
                                        OR: [
                                            { offerValidTo: null },
                                            { offerValidTo: { gte: now } },
                                        ],
                                    },
                                ],
                            },
                        },
                        {
                            productType: ProductType.VARIABLE,
                            variableProduct: {
                                variants: {
                                    some: {
                                        offerPrice: { not: null },
                                        isEnabled: true,
                                        discountPercentage: discountFilter,
                                        AND: [
                                            {
                                                OR: [
                                                    { offerValidFrom: null },
                                                    { offerValidFrom: { lte: now } },
                                                ],
                                            },
                                            {
                                                OR: [
                                                    { offerValidTo: null },
                                                    { offerValidTo: { gte: now } },
                                                ],
                                            },
                                        ],
                                    },
                                },
                            },
                        },
                    ],
                },
                include: PRODUCT_LIST_INCLUDE,
            }),
            // Wholesale: only discount-based types (FIXED_PRICE has no discount concept)
            this.prisma.product.findMany({
                where: {
                    status: ProductStatus.APPROVED,
                    availability: true,
                    ...searchCondition,
                    OR: [
                        {
                            productType: ProductType.WHOLESALE_SINGLE,
                            wholesaleSingleProduct: { discountType: { in: WHOLESALE_DISCOUNT_TYPES } },
                        },
                        {
                            productType: ProductType.WHOLESALE_VARIABLE,
                            wholesaleVariableProduct: { discountType: { in: WHOLESALE_DISCOUNT_TYPES } },
                        },
                    ],
                },
                include: PRODUCT_LIST_INCLUDE,
            }),
        ]);

        // Filter wholesale: include if any tier's calculated discount % is in range
        const filteredWholesale = wholesaleProducts.filter(p =>
            this.wholesaleHasDiscountInRange(p, from, to),
        );

        await this.offerCleanup.runForList(retailProducts);

        const withDiscount = [
            ...retailProducts.map(p => ({
                product: p,
                discountPercentage: this.getBestRetailDiscount(p, now),
            })),
            ...filteredWholesale.map(p => ({
                product: p,
                discountPercentage: this.getBestWholesaleDiscount(p),
            })),
        ];

        withDiscount.sort((a, b) => b.discountPercentage - a.discountPercentage);

        return this.paginate(
            withDiscount,
            page,
            limit,
            ({ product, discountPercentage }) => ({ ...mapToListItem(product), discountPercentage }),
        );
    }

    // ─── Private helpers ──────────────────────────────────────────────────────

    private paginate<T, R>(
        all: T[],
        page: number,
        limit: number,
        mapper: (item: T) => R,
    ) {
        const total = all.length;
        const totalPages = Math.ceil(total / limit);
        const skip = (page - 1) * limit;
        return {
            data: all.slice(skip, skip + limit).map(mapper),
            pagination: {
                total,
                page,
                limit,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1,
            },
        };
    }

    private getBestRetailDiscount(product: any, now: Date): number {
        if (product.productType === ProductType.SINGLE) {
            const sp = product.singleProduct;
            if (!sp?.hasOfferPrice || sp.offerPrice == null) return 0;
            if (!isOfferActive(sp.offerValidFrom ?? null, sp.offerValidTo ?? null, now)) return 0;
            const base = Number(sp.price);
            return base > 0 ? Math.round(((base - Number(sp.offerPrice)) / base) * 100) : 0;
        }
        if (product.productType === ProductType.VARIABLE) {
            const display = getDisplayPrice(product);
            const offer = getOfferPrice(product, now);
            if (offer === null || display === 0) return 0;
            return Math.round(((display - offer) / display) * 100);
        }
        return 0;
    }

    private wholesaleHasDiscountInRange(
        product: any,
        from: number,
        to: number | undefined,
    ): boolean {
        const typeProduct = product.wholesaleSingleProduct ?? product.wholesaleVariableProduct;
        if (!typeProduct) return false;
        const tiers: any[] = Array.isArray(typeProduct.priceTiers) ? typeProduct.priceTiers : [];
        return tiers.some(tier => {
            const pct = this.calcTierDiscountPct(tier, typeProduct.discountType);
            if (pct === null) return false;
            return pct >= from && (to === undefined || pct <= to);
        });
    }

    private getBestWholesaleDiscount(product: any): number {
        const typeProduct = product.wholesaleSingleProduct ?? product.wholesaleVariableProduct;
        if (!typeProduct) return 0;
        const tiers: any[] = Array.isArray(typeProduct.priceTiers) ? typeProduct.priceTiers : [];
        return tiers.reduce((best, tier) => {
            const pct = this.calcTierDiscountPct(tier, typeProduct.discountType);
            return pct !== null && pct > best ? pct : best;
        }, 0);
    }

    private buildSearchCondition(search: string | undefined): object {
        if (!search?.trim()) return {};
        const term = search.trim();
        return {
            AND: [
                {
                    OR: [
                        { title: { contains: term, mode: 'insensitive' } },
                        { titleLower: { contains: term.toLowerCase() } },
                        { searchKeywords: { hasSome: [term.toLowerCase()] } },
                        { brand: { name: { contains: term, mode: 'insensitive' } } },
                    ],
                },
            ],
        };
    }

    private calcTierDiscountPct(tier: any, discountType: string): number | null {
        // DISCOUNT_PERCENTAGE / CARTON_DISCOUNT_PERCENTAGE: stored directly
        if (tier.discountPercentage != null) return Number(tier.discountPercentage);

        // DISCOUNT_AMOUNT: (discountAmount / unitPrice) * 100
        if (
            discountType === WholesaleDiscountType.DISCOUNT_AMOUNT &&
            tier.discountAmount != null &&
            tier.unitPrice != null
        ) {
            const base = Number(tier.unitPrice);
            return base > 0 ? Math.round((Number(tier.discountAmount) / base) * 100) : null;
        }

        // CARTON_DISCOUNT_AMOUNT: (discountAmount / cartonPrice) * 100
        if (
            discountType === WholesaleDiscountType.CARTON_DISCOUNT_AMOUNT &&
            tier.discountAmount != null &&
            tier.cartonPrice != null
        ) {
            const base = Number(tier.cartonPrice);
            return base > 0 ? Math.round((Number(tier.discountAmount) / base) * 100) : null;
        }

        return null;
    }
}
