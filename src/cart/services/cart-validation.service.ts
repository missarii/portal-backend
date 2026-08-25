import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductStatus, ProductType, CartItemHiddenReason } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { MediaCenterService } from '../../media-center/services/media-center.service';

// ─── Shared types ─────────────────────────────────────────────────────────────

export interface RemovedItem {
    cartItemId: string;
    productTitle: string;
    productImage: string | null;
    variantName: string | null;
    storeName: string | null;
}

export interface QuantityReducedItem {
    cartItemId: string;
    productTitle: string;
    productImage: string | null;
    variantName: string | null;
    previousQty: number;
    newQty: number;
}

export interface PriceChangedItem {
    cartItemId: string;
    productTitle: string;
    productImage: string | null;
    variantName: string | null;
    previousPrice: number;
    newPrice: number;
}

export interface BelowMoqItem {
    cartItemId: string;
    productTitle: string;
    productImage: string | null;
    variantName: string | null;
    currentQty: number;
    requiredMoq: number;
}

export interface CartValidationSummary {
    removed: {
        unavailable: RemovedItem[];
        holidayMode: RemovedItem[];
        outOfStock: RemovedItem[];
        variantUnavailable: RemovedItem[];
    };
    updated: {
        quantityReduced: QuantityReducedItem[];
        priceIncreased: PriceChangedItem[];
        priceDecreased: PriceChangedItem[];
    };
    flagged: {
        belowMOQ: BelowMoqItem[];
    };
    hasChanges: boolean;
}

export function emptySummary(): CartValidationSummary {
    return {
        removed: { unavailable: [], holidayMode: [], outOfStock: [], variantUnavailable: [] },
        updated: { quantityReduced: [], priceIncreased: [], priceDecreased: [] },
        flagged: { belowMOQ: [] },
        hasChanges: false,
    };
}

// ─── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class CartValidationService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly mediaCenterService: MediaCenterService,
    ) {}

    // ── Log management ────────────────────────────────────────────────────────

    async hasUnreadChanges(cartId: string): Promise<{ hasAvailabilityChanges: boolean; hasOrderChanges: boolean }> {
        const logs = await this.prisma.cartValidationLog.findMany({
            where: { cartId, isRead: false, hasChanges: true },
            select: { removed: true, updated: true, flagged: true },
        });

        let hasAvailabilityChanges = false;
        let hasOrderChanges = false;

        for (const log of logs) {
            const r = log.removed as any;
            const u = log.updated as any;
            const f = log.flagged as any;
            if (r?.unavailable?.length || r?.holidayMode?.length || r?.outOfStock?.length || r?.variantUnavailable?.length) {
                hasAvailabilityChanges = true;
            }
            if (u?.quantityReduced?.length || u?.priceIncreased?.length || u?.priceDecreased?.length || f?.belowMOQ?.length) {
                hasOrderChanges = true;
            }
            if (hasAvailabilityChanges && hasOrderChanges) break;
        }

        return { hasAvailabilityChanges, hasOrderChanges };
    }

    async getChanges(cartId: string) {
        const logs = await this.prisma.cartValidationLog.findMany({
            where: { cartId, isRead: false, hasChanges: true },
            orderBy: { createdAt: 'desc' },
        });
        if (logs.length === 0) return null;

        // Aggregate all unread logs into one response
        const merged = emptySummary();
        for (const log of logs) {
            const r = log.removed as any;
            const u = log.updated as any;
            const f = log.flagged as any;
            if (r.unavailable)       merged.removed.unavailable.push(...r.unavailable);
            if (r.holidayMode)       merged.removed.holidayMode.push(...r.holidayMode);
            if (r.outOfStock)        merged.removed.outOfStock.push(...r.outOfStock);
            if (r.variantUnavailable) merged.removed.variantUnavailable.push(...r.variantUnavailable);
            if (u.quantityReduced)   merged.updated.quantityReduced.push(...u.quantityReduced);
            if (u.priceIncreased)    merged.updated.priceIncreased.push(...u.priceIncreased);
            if (u.priceDecreased)    merged.updated.priceDecreased.push(...u.priceDecreased);
            if (f.belowMOQ)          merged.flagged.belowMOQ.push(...f.belowMOQ);
        }
        merged.hasChanges = true;
        return merged;
    }

    async acknowledgeChanges(cartId: string): Promise<void> {
        await this.prisma.cartValidationLog.updateMany({
            where: { cartId, isRead: false },
            data: { isRead: true, readAt: new Date() },
        });
    }

    // Mark only the availability section as read — zeros out removed.* and marks
    // log as read if no order changes remain.
    async acknowledgeAvailabilityChanges(cartId: string): Promise<void> {
        await this.clearAvailabilityChanges(cartId);
    }

    // Mark only the order changes section as read — zeros out updated.* + flagged.*
    // and marks log as read if no availability changes remain.
    async acknowledgeOrderChanges(cartId: string): Promise<void> {
        await this.clearOrderChanges(cartId);
    }

    async clearChanges(cartId: string): Promise<void> {
        await this.prisma.cartValidationLog.deleteMany({ where: { cartId } });
    }

    // Clear only the "Product Availability" section (removed.*) from unread logs.
    // If a log has no remaining changes after clearing, mark it read.
    async clearAvailabilityChanges(cartId: string): Promise<void> {
        const logs = await this.prisma.cartValidationLog.findMany({
            where: { cartId, isRead: false, hasChanges: true },
        });

        const emptyRemoved = { unavailable: [], holidayMode: [], outOfStock: [], variantUnavailable: [] };

        for (const log of logs) {
            const updated = log.updated as any;
            const flagged = log.flagged as any;
            const stillHasChanges =
                (updated?.quantityReduced?.length > 0) ||
                (updated?.priceIncreased?.length > 0) ||
                (updated?.priceDecreased?.length > 0) ||
                (flagged?.belowMOQ?.length > 0);

            await this.prisma.cartValidationLog.update({
                where: { id: log.id },
                data: {
                    removed: emptyRemoved as any,
                    hasChanges: stillHasChanges,
                    ...(stillHasChanges ? {} : { isRead: true, readAt: new Date() }),
                },
            });
        }
    }

    // Clear only the "Order Changes" section (updated.* + flagged.*) from unread logs.
    // If a log has no remaining changes after clearing, mark it read.
    async clearOrderChanges(cartId: string): Promise<void> {
        const logs = await this.prisma.cartValidationLog.findMany({
            where: { cartId, isRead: false, hasChanges: true },
        });

        const emptyUpdated = { quantityReduced: [], priceIncreased: [], priceDecreased: [] };
        const emptyFlagged = { belowMOQ: [] };

        for (const log of logs) {
            const removed = log.removed as any;
            const stillHasChanges =
                (removed?.unavailable?.length > 0) ||
                (removed?.holidayMode?.length > 0) ||
                (removed?.outOfStock?.length > 0) ||
                (removed?.variantUnavailable?.length > 0);

            await this.prisma.cartValidationLog.update({
                where: { id: log.id },
                data: {
                    updated: emptyUpdated as any,
                    flagged: emptyFlagged as any,
                    hasChanges: stillHasChanges,
                    ...(stillHasChanges ? {} : { isRead: true, readAt: new Date() }),
                },
            });
        }
    }

    async createLog(cartId: string, summary: CartValidationSummary, source: string): Promise<void> {
        if (!summary.hasChanges) return;
        await this.prisma.cartValidationLog.create({
            data: {
                cartId,
                removed: summary.removed as any,
                updated: summary.updated as any,
                flagged: summary.flagged as any,
                hasChanges: true,
                source,
            },
        });
    }

    // ── Full validation (used by POST /orders final guard) ────────────────────
    // Runs all 7 scenarios, applies DB changes in transaction, returns summary.

    async validateAndApply(
        items: any[],   // CartItem rows with product included
        source: string,
    ): Promise<CartValidationSummary> {
        const summary = emptySummary();
        const dbOps: any[] = [];

        // Group items by cartId for log creation
        const cartIds = new Set<string>(items.map((i: any) => i.cartId));

        for (const item of items) {
            const product = item.product;
            const primaryImage = await this.resolveImage(product, item.variantId);
            const variantName = this.resolveVariantLabel(product, item.variantId);
            const storeName = product.seller?.store?.storeName ?? null;

            const base: RemovedItem = {
                cartItemId: item.id,
                productTitle: product.title,
                productImage: primaryImage,
                variantName,
                storeName,
            };

            // ── 1. Store holiday mode ─────────────────────────────────────────
            if (product.seller?.store?.isHolidayMode) {
                summary.removed.holidayMode.push(base);
                summary.hasChanges = true;
                dbOps.push(this.prisma.cartItem.update({
                    where: { id: item.id },
                    data: { isHidden: true, hiddenReason: CartItemHiddenReason.STORE_ON_HOLIDAY },
                }));
                continue;
            }

            // ── 2. Product unavailable ────────────────────────────────────────
            if (product.status === ProductStatus.OUT_OF_STOCK) {
                summary.removed.outOfStock.push(base);
                summary.hasChanges = true;
                dbOps.push(this.prisma.cartItem.update({
                    where: { id: item.id },
                    data: { isHidden: true, hiddenReason: CartItemHiddenReason.OUT_OF_STOCK },
                }));
                continue;
            }

            if (
                product.status !== ProductStatus.APPROVED ||
                !product.availability
            ) {
                summary.removed.unavailable.push(base);
                summary.hasChanges = true;
                dbOps.push(this.prisma.cartItem.update({
                    where: { id: item.id },
                    data: { isHidden: true, hiddenReason: CartItemHiddenReason.PRODUCT_UNAVAILABLE },
                }));
                continue;
            }

            // ── Type-specific checks ──────────────────────────────────────────
            switch (product.productType as ProductType) {
                case ProductType.SINGLE: {
                    const sp = product.singleProduct;
                    if (!sp) break;

                    // 4. Quantity > stock (clamp)
                    if (sp.stock < item.quantity && sp.stock > 0) {
                        summary.updated.quantityReduced.push({
                            ...base, previousQty: item.quantity, newQty: sp.stock,
                        });
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id }, data: { quantity: sp.stock },
                        }));
                    }

                    // 6/7. Price change
                    const currentPrice = this.resolveEffectiveSinglePrice(sp);
                    if (item.snapshotPrice !== null && item.snapshotPrice !== undefined) {
                        const snap = Number(item.snapshotPrice);
                        if (Math.abs(currentPrice - snap) > 0.001) {
                            const entry: PriceChangedItem = {
                                ...base, previousPrice: snap, newPrice: currentPrice,
                            };
                            if (currentPrice > snap) summary.updated.priceIncreased.push(entry);
                            else summary.updated.priceDecreased.push(entry);
                            summary.hasChanges = true;
                            dbOps.push(this.prisma.cartItem.update({
                                where: { id: item.id },
                                data: { snapshotPrice: new Decimal(currentPrice) },
                            }));
                        }
                    }
                    break;
                }

                case ProductType.VARIABLE: {
                    const variant = product.variableProduct?.variants?.find(
                        (v: any) => v.id === item.variantId,
                    );

                    if (!variant || !variant.isEnabled || variant.status !== 'ACTIVE') {
                        summary.removed.variantUnavailable.push(base);
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id },
                            data: { isHidden: true, hiddenReason: CartItemHiddenReason.VARIANT_UNAVAILABLE },
                        }));
                        break;
                    }

                    // Clamp quantity
                    if (variant.stock < item.quantity && variant.stock > 0) {
                        summary.updated.quantityReduced.push({
                            ...base, previousQty: item.quantity, newQty: variant.stock,
                        });
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id }, data: { quantity: variant.stock },
                        }));
                    }

                    // Price change
                    const currentVPrice = this.resolveEffectiveVariantPrice(variant);
                    if (item.snapshotPrice !== null && item.snapshotPrice !== undefined) {
                        const snap = Number(item.snapshotPrice);
                        if (Math.abs(currentVPrice - snap) > 0.001) {
                            const entry: PriceChangedItem = {
                                ...base, previousPrice: snap, newPrice: currentVPrice,
                            };
                            if (currentVPrice > snap) summary.updated.priceIncreased.push(entry);
                            else summary.updated.priceDecreased.push(entry);
                            summary.hasChanges = true;
                            dbOps.push(this.prisma.cartItem.update({
                                where: { id: item.id },
                                data: { snapshotPrice: new Decimal(currentVPrice) },
                            }));
                        }
                    }
                    break;
                }

                case ProductType.WHOLESALE_SINGLE: {
                    const wsp = product.wholesaleSingleProduct;
                    if (!wsp) break;

                    // Clamp
                    if (wsp.stock < item.quantity && wsp.stock > 0) {
                        summary.updated.quantityReduced.push({
                            ...base, previousQty: item.quantity, newQty: wsp.stock,
                        });
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id }, data: { quantity: wsp.stock },
                        }));
                    }

                    // MOQ check
                    const moq = wsp.minimumOrderQuantity ?? 1;
                    if (item.quantity < moq) {
                        summary.flagged.belowMOQ.push({
                            ...base, currentQty: item.quantity, requiredMoq: moq,
                        });
                        summary.hasChanges = true;
                    }
                    break;
                }

                case ProductType.WHOLESALE_VARIABLE: {
                    const wvp = product.wholesaleVariableProduct;
                    const variant = wvp?.variants?.find((v: any) => v.id === item.variantId);

                    if (!variant || !variant.availability) {
                        summary.removed.variantUnavailable.push(base);
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id },
                            data: { isHidden: true, hiddenReason: CartItemHiddenReason.VARIANT_UNAVAILABLE },
                        }));
                        break;
                    }

                    // Clamp per-variant stock
                    if (variant.stock < item.quantity && variant.stock > 0) {
                        summary.updated.quantityReduced.push({
                            ...base, previousQty: item.quantity, newQty: variant.stock,
                        });
                        summary.hasChanges = true;
                        dbOps.push(this.prisma.cartItem.update({
                            where: { id: item.id }, data: { quantity: variant.stock },
                        }));
                    }

                    // MOQ check (combined quantity handled by caller)
                    const wvMoq = wvp?.minimumOrderQuantity ?? 1;
                    if (item.quantity < wvMoq) {
                        summary.flagged.belowMOQ.push({
                            ...base, currentQty: item.quantity, requiredMoq: wvMoq,
                        });
                        summary.hasChanges = true;
                    }
                    break;
                }
            }
        }

        // Apply all DB changes
        if (dbOps.length > 0) {
            await this.prisma.$transaction(dbOps);
        }

        // Create log per affected cart
        if (summary.hasChanges) {
            for (const cartId of cartIds) {
                await this.createLog(cartId, summary, source);
            }
        }

        return summary;
    }

    // ── Quick check used by GET /cart (no DB writes, data already loaded) ─────
    // Returns item IDs that should be soft-hidden and the reason.

    quickCheckItems(items: any[]): Array<{ id: string; reason: CartItemHiddenReason }> {
        const toHide: Array<{ id: string; reason: CartItemHiddenReason }> = [];

        for (const item of items) {
            const product = item.product;
            if (product.seller?.store?.isHolidayMode) {
                toHide.push({ id: item.id, reason: CartItemHiddenReason.STORE_ON_HOLIDAY });
                continue;
            }
            if (product.status === ProductStatus.OUT_OF_STOCK) {
                toHide.push({ id: item.id, reason: CartItemHiddenReason.OUT_OF_STOCK });
                continue;
            }
            if (product.status !== ProductStatus.APPROVED || !product.availability) {
                toHide.push({ id: item.id, reason: CartItemHiddenReason.PRODUCT_UNAVAILABLE });
                continue;
            }
            // Variable variant check
            if (product.productType === ProductType.VARIABLE) {
                const variant = product.variableProduct?.variants?.find(
                    (v: any) => v.id === item.variantId,
                );
                if (!variant || !variant.isEnabled || variant.status !== 'ACTIVE') {
                    toHide.push({ id: item.id, reason: CartItemHiddenReason.VARIANT_UNAVAILABLE });
                }
            }
            if (product.productType === ProductType.WHOLESALE_VARIABLE) {
                const variant = product.wholesaleVariableProduct?.variants?.find(
                    (v: any) => v.id === item.variantId,
                );
                if (!variant || !variant.availability) {
                    toHide.push({ id: item.id, reason: CartItemHiddenReason.VARIANT_UNAVAILABLE });
                }
            }
        }

        return toHide;
    }

    // ── Price helpers ─────────────────────────────────────────────────────────

    resolveSnapshotPrice(product: any, variantId: string | null): Decimal | null {
        const now = new Date();
        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                if (!sp) return null;
                const price = this.resolveEffectiveSinglePrice(sp);
                return new Decimal(price);
            }
            case ProductType.VARIABLE: {
                const variant = product.variableProduct?.variants?.find(
                    (v: any) => v.id === variantId,
                );
                if (!variant) return null;
                const price = this.resolveEffectiveVariantPrice(variant);
                return new Decimal(price);
            }
            default:
                return null; // wholesale tier pricing not tracked via snapshotPrice
        }
    }

    private resolveEffectiveSinglePrice(sp: any): number {
        const now = new Date();
        const hasActiveOffer =
            sp.hasOfferPrice &&
            sp.offerPrice !== null &&
            (!sp.offerValidFrom || new Date(sp.offerValidFrom) <= now) &&
            (!sp.offerValidTo || new Date(sp.offerValidTo) >= now);
        return hasActiveOffer ? Number(sp.offerPrice) : Number(sp.price);
    }

    private resolveEffectiveVariantPrice(v: any): number {
        const now = new Date();
        const hasActiveOffer =
            v.offerPrice !== null &&
            (!v.offerValidFrom || new Date(v.offerValidFrom) <= now) &&
            (!v.offerValidTo || new Date(v.offerValidTo) >= now);
        return hasActiveOffer ? Number(v.offerPrice) : Number(v.price);
    }

    private async resolveImage(product: any, variantId: string | null): Promise<string | null> {
        const img = product.images?.find((i: any) => i.isPrimary) ?? product.images?.[0];
        return this.mediaCenterService.resolveMediaFileUrl(img?.mediaFile ?? null);
    }

    private resolveVariantLabel(product: any, variantId: string | null): string | null {
        if (!variantId) return null;
        const variants =
            product.variableProduct?.variants ??
            product.wholesaleVariableProduct?.variants ?? [];
        const v = variants.find((x: any) => x.id === variantId);
        return v?.variantName ?? null;
    }
}
