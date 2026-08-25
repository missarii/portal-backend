import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { CartItemHiddenReason } from '@prisma/client';
import { MediaCenterService } from '../../media-center/services/media-center.service';
import {
    CartValidationService,
    emptySummary,
    RemovedItem,
    PriceChangedItem,
} from '../services/cart-validation.service';
import { Decimal } from '@prisma/client/runtime/library';

export const CART_VALIDATION_QUEUE = 'cart-validation';

export type CartValidationJobName =
    | 'store-holiday-enable'
    | 'store-holiday-disable'
    | 'product-unavailable'
    | 'product-available'
    | 'product-hard-remove'
    | 'product-out-of-stock'
    | 'product-restocked'
    | 'price-changed'
    | 'moq-changed'
    | 'variant-unavailable'
    | 'variant-available';

// ─── Shared product select for removed-item handlers ─────────────────────────
// Includes variant data so variantName resolves correctly for VARIABLE products.
// Image query orders by sortOrder (no isPrimary filter) to always get a thumbnail.

const REMOVED_ITEM_PRODUCT_SELECT = {
    title: true,
    images: {
        orderBy: { sortOrder: 'asc' as const },
        take: 1,
        include: { mediaFile: { select: { s3Url: true, s3Key: true, isPublic: true } } },
    },
    seller: { select: { store: { select: { storeName: true } } } },
    variableProduct: {
        select: {
            variants: { select: { id: true, variantName: true } },
        },
    },
    wholesaleVariableProduct: {
        select: {
            variants: { select: { id: true, variantName: true } },
        },
    },
} as const;

@Processor(CART_VALIDATION_QUEUE)
export class CartValidationProcessor extends WorkerHost {
    private readonly logger = new Logger(CartValidationProcessor.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly validationService: CartValidationService,
        private readonly mediaCenterService: MediaCenterService,
    ) {
        super();
    }

    async process(job: Job): Promise<void> {
        this.logger.debug(`Processing cart-validation job: ${job.name}`);
        try {
            switch (job.name as CartValidationJobName) {
                case 'store-holiday-enable':   return this.onStoreHolidayEnable(job.data);
                case 'store-holiday-disable':  return this.onStoreHolidayDisable(job.data);
                case 'product-unavailable':    return this.onProductUnavailable(job.data);
                case 'product-available':      return this.onProductAvailable(job.data);
                case 'product-hard-remove':    return this.onProductHardRemove(job.data);
                case 'product-out-of-stock':   return this.onProductOutOfStock(job.data);
                case 'product-restocked':      return this.onProductRestocked(job.data);
                case 'price-changed':          return this.onPriceChanged(job.data);
                case 'moq-changed':            return this.onMoqChanged(job.data);
                case 'variant-unavailable':    return this.onVariantUnavailable(job.data);
                case 'variant-available':      return this.onVariantAvailable(job.data);
                default:
                    this.logger.warn(`Unknown cart-validation job: ${job.name}`);
            }
        } catch (err) {
            this.logger.error(`Failed to process cart-validation job ${job.name}: ${err.message}`, err.stack);
            throw err;
        }
    }

    // ── Store holiday enable: soft-hide all cart items from this seller ────────

    private async onStoreHolidayEnable({ sellerId }: { sellerId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: { isHidden: false, product: { sellerId } },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: true, hiddenReason: CartItemHiddenReason.STORE_ON_HOLIDAY },
        });

        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.removed.holidayMode.push(await this.toRemovedItem(item));
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');
    }

    // ── Store holiday disable: un-hide + clean log records ───────────────────

    private async onStoreHolidayDisable({ sellerId }: { sellerId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: {
                isHidden: true,
                hiddenReason: CartItemHiddenReason.STORE_ON_HOLIDAY,
                product: { sellerId },
            },
            select: { id: true, cartId: true },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: false, hiddenReason: null },
        });

        await this.cleanupRemovedFromLogs(items, 'holidayMode');
    }

    // ── Product unavailable: soft-hide ────────────────────────────────────────

    private async onProductUnavailable({ productId }: { productId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: { isHidden: false, productId },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: true, hiddenReason: CartItemHiddenReason.PRODUCT_UNAVAILABLE },
        });

        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.removed.unavailable.push(await this.toRemovedItem(item));
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');
    }

    // ── Product available: un-hide + clean log records ────────────────────────

    private async onProductAvailable({ productId }: { productId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: {
                isHidden: true,
                hiddenReason: CartItemHiddenReason.PRODUCT_UNAVAILABLE,
                productId,
            },
            select: { id: true, cartId: true },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: false, hiddenReason: null },
        });

        await this.cleanupRemovedFromLogs(items, 'unavailable');
    }

    // ── Product hard remove: delete from all carts (DELETED/VIOLATION) ────────

    private async onProductHardRemove({ productId }: { productId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: { productId },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        // Log before deleting so we still have cart associations
        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.removed.unavailable.push(await this.toRemovedItem(item));
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');

        await this.prisma.cartItem.deleteMany({ where: { productId } });
    }

    // ── Product out of stock: soft-hide ───────────────────────────────────────

    private async onProductOutOfStock({ productId }: { productId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: { isHidden: false, productId },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: true, hiddenReason: CartItemHiddenReason.OUT_OF_STOCK },
        });

        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.removed.outOfStock.push(await this.toRemovedItem(item));
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');
    }

    // ── Product restocked: un-hide + clean log records ────────────────────────

    private async onProductRestocked({ productId }: { productId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: {
                isHidden: true,
                hiddenReason: CartItemHiddenReason.OUT_OF_STOCK,
                productId,
            },
            select: { id: true, cartId: true },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: false, hiddenReason: null },
        });

        await this.cleanupRemovedFromLogs(items, 'outOfStock');
    }

    // ── Price changed: update snapshotPrice + log diff ────────────────────────

    private async onPriceChanged({ productId, variantId }: { productId: string; variantId?: string }) {
        const where: any = { isHidden: false, productId };
        if (variantId) where.variantId = variantId;

        const items = await this.prisma.cartItem.findMany({
            where,
            include: {
                product: {
                    select: {
                        title: true,
                        productType: true,
                        images: {
                            orderBy: { sortOrder: 'asc' as const },
                            take: 1,
                            include: { mediaFile: { select: { s3Url: true, s3Key: true, isPublic: true } } },
                        },
                        seller: { select: { store: { select: { storeName: true } } } },
                        singleProduct: { select: { price: true, offerPrice: true, hasOfferPrice: true, offerValidFrom: true, offerValidTo: true } },
                        variableProduct: {
                            include: {
                                variants: {
                                    select: { id: true, variantName: true, price: true, offerPrice: true, offerValidFrom: true, offerValidTo: true },
                                },
                            },
                        },
                    },
                },
            },
        });
        if (items.length === 0) return;

        const affectedItems: Array<{ item: any; previousPrice: number; newPrice: number }> = [];

        for (const item of items) {
            const newSnapshot = this.validationService.resolveSnapshotPrice(item.product, item.variantId);
            if (newSnapshot === null) continue;

            const newPrice = Number(newSnapshot);
            const oldPrice = item.snapshotPrice !== null ? Number(item.snapshotPrice) : newPrice;

            if (Math.abs(newPrice - oldPrice) > 0.001) {
                affectedItems.push({ item, previousPrice: oldPrice, newPrice });
                await this.prisma.cartItem.update({
                    where: { id: item.id },
                    data: { snapshotPrice: newSnapshot },
                });
            }
        }

        if (affectedItems.length === 0) return;

        const byCart = new Map<string, typeof affectedItems>();
        for (const a of affectedItems) {
            const cartId = a.item.cartId;
            if (!byCart.has(cartId)) byCart.set(cartId, []);
            byCart.get(cartId)!.push(a);
        }

        for (const [cartId, changes] of byCart) {
            const summary = emptySummary();
            for (const { item, previousPrice, newPrice } of changes) {
                const entry: PriceChangedItem = {
                    cartItemId: item.id,
                    productTitle: item.product.title,
                    productImage: await this.resolveImageUrl(item.product),
                    variantName: this.resolveVariantLabelFromProduct(item.product, item.variantId),
                    previousPrice,
                    newPrice,
                };
                if (newPrice > previousPrice) summary.updated.priceIncreased.push(entry);
                else summary.updated.priceDecreased.push(entry);
            }
            summary.hasChanges = true;
            await this.validationService.createLog(cartId, summary, 'BULL_JOB');
        }
    }

    // ── MOQ changed: flag items below new MOQ ─────────────────────────────────

    private async onMoqChanged({ productId, newMoq }: { productId: string; newMoq: number }) {
        const items = await this.prisma.cartItem.findMany({
            where: { isHidden: false, productId, quantity: { lt: newMoq } },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.flagged.belowMOQ.push({
                cartItemId: item.id,
                productTitle: item.product.title,
                productImage: await this.resolveImageUrl(item.product),
                variantName: this.resolveVariantLabelFromProduct(item.product, item.variantId),
                currentQty: item.quantity,
                requiredMoq: newMoq,
            });
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');
    }

    // ── Variant unavailable: soft-hide ────────────────────────────────────────

    private async onVariantUnavailable({ productId, variantId }: { productId: string; variantId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: { isHidden: false, productId, variantId },
            include: { product: { select: REMOVED_ITEM_PRODUCT_SELECT } },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: true, hiddenReason: CartItemHiddenReason.VARIANT_UNAVAILABLE },
        });

        await this.createLogsPerCart(items, async (item) => {
            const summary = emptySummary();
            summary.removed.variantUnavailable.push(await this.toRemovedItem(item));
            summary.hasChanges = true;
            return summary;
        }, 'BULL_JOB');
    }

    // ── Variant available: un-hide + clean log records ────────────────────────

    private async onVariantAvailable({ productId, variantId }: { productId: string; variantId: string }) {
        const items = await this.prisma.cartItem.findMany({
            where: {
                isHidden: true,
                hiddenReason: CartItemHiddenReason.VARIANT_UNAVAILABLE,
                productId,
                variantId,
            },
            select: { id: true, cartId: true },
        });
        if (items.length === 0) return;

        await this.prisma.cartItem.updateMany({
            where: { id: { in: items.map(i => i.id) } },
            data: { isHidden: false, hiddenReason: null },
        });

        await this.cleanupRemovedFromLogs(items, 'variantUnavailable');
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private async toRemovedItem(item: any): Promise<RemovedItem> {
        return {
            cartItemId: item.id,
            productTitle: item.product.title,
            productImage: await this.resolveImageUrl(item.product),
            variantName: this.resolveVariantLabelFromProduct(item.product, item.variantId),
            storeName: item.product.seller?.store?.storeName ?? null,
        };
    }

    /**
     * Resolve the displayable URL for a product's primary image.
     *
     * Media Center files (the default source for product images) are stored as
     * private R2 objects with an EMPTY `MediaFile.s3Url` — only `s3Key` is
     * persisted. We must generate a pre-signed URL for private files, otherwise
     * the productImage stored in the cart change logs is empty and fails to
     * render in the Order Changes / Product Availability lists.
     */
    private async resolveImageUrl(product: any): Promise<string | null> {
        const img = product?.images?.[0] ?? null;
        return this.mediaCenterService.resolveMediaFileUrl(img?.mediaFile ?? null);
    }

    private resolveVariantLabelFromProduct(product: any, variantId: string | null): string | null {
        if (!variantId) return null;
        const variants =
            product.variableProduct?.variants ??
            product.wholesaleVariableProduct?.variants ?? [];
        return variants.find((v: any) => v.id === variantId)?.variantName ?? null;
    }

    /**
     * When a condition clears (holiday off, stock restored, product re-enabled, variant re-enabled),
     * remove the corresponding cartItemId entries from unread log records.
     * If a log has no remaining changes after cleanup, delete it entirely.
     */
    private async cleanupRemovedFromLogs(
        items: Array<{ id: string; cartId: string }>,
        field: 'holidayMode' | 'unavailable' | 'outOfStock' | 'variantUnavailable',
    ) {
        if (items.length === 0) return;

        const recoveredIds = new Set(items.map(i => i.id));
        const cartIds = [...new Set(items.map(i => i.cartId))];

        const logs = await this.prisma.cartValidationLog.findMany({
            where: { cartId: { in: cartIds }, isRead: false, hasChanges: true },
        });

        for (const log of logs) {
            const removed = log.removed as any;
            const updated = log.updated as any;
            const flagged = log.flagged as any;

            // Filter out the recovered cart item IDs from the relevant removed section
            if (removed[field]) {
                removed[field] = removed[field].filter(
                    (e: any) => !recoveredIds.has(e.cartItemId),
                );
            }

            const hasRemovedChanges =
                (removed.unavailable?.length ?? 0) > 0 ||
                (removed.holidayMode?.length ?? 0) > 0 ||
                (removed.outOfStock?.length ?? 0) > 0 ||
                (removed.variantUnavailable?.length ?? 0) > 0;

            const hasOrderChanges =
                (updated?.quantityReduced?.length ?? 0) > 0 ||
                (updated?.priceIncreased?.length ?? 0) > 0 ||
                (updated?.priceDecreased?.length ?? 0) > 0 ||
                (flagged?.belowMOQ?.length ?? 0) > 0;

            const stillHasChanges = hasRemovedChanges || hasOrderChanges;

            if (!stillHasChanges) {
                await this.prisma.cartValidationLog.delete({ where: { id: log.id } });
            } else {
                await this.prisma.cartValidationLog.update({
                    where: { id: log.id },
                    data: { removed: removed as any, hasChanges: true },
                });
            }
        }
    }

    /** Create one CartValidationLog per cartId from an array of cart items */
    private async createLogsPerCart(
        items: any[],
        buildSummary: (item: any) => Promise<ReturnType<typeof emptySummary>>,
        source: string,
    ) {
        const byCart = new Map<string, any[]>();
        for (const item of items) {
            if (!byCart.has(item.cartId)) byCart.set(item.cartId, []);
            byCart.get(item.cartId)!.push(item);
        }

        for (const [cartId, cartItems] of byCart) {
            const merged = emptySummary();
            for (const item of cartItems) {
                const s = await buildSummary(item);
                merged.removed.unavailable.push(...s.removed.unavailable);
                merged.removed.holidayMode.push(...s.removed.holidayMode);
                merged.removed.outOfStock.push(...s.removed.outOfStock);
                merged.removed.variantUnavailable.push(...s.removed.variantUnavailable);
                merged.updated.quantityReduced.push(...s.updated.quantityReduced);
                merged.updated.priceIncreased.push(...s.updated.priceIncreased);
                merged.updated.priceDecreased.push(...s.updated.priceDecreased);
                merged.flagged.belowMOQ.push(...s.flagged.belowMOQ);
                if (s.hasChanges) merged.hasChanges = true;
            }
            await this.validationService.createLog(cartId, merged, source);
        }
    }
}
