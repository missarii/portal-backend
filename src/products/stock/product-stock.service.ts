import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ProductType, ProductStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

@Injectable()
export class ProductStockService {
    constructor(
        private readonly prisma: PrismaService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    /**
     * Decrements stock for any product type and syncs OUT_OF_STOCK status
     * atomically within the caller's transaction.
     */
    async deductStock(
        tx: any,
        product: { id: string; productType: ProductType },
        variantId: string | null,
        quantity: number,
    ): Promise<void> {
        let newTotalStock: number;

        switch (product.productType) {
            case ProductType.SINGLE: {
                const updated = await tx.singleProduct.update({
                    where: { productId: product.id },
                    data: { stock: { decrement: quantity } },
                    select: { stock: true },
                });
                newTotalStock = updated.stock;
                break;
            }
            case ProductType.VARIABLE: {
                if (variantId) {
                    await tx.productVariant.update({
                        where: { id: variantId },
                        data: { stock: { decrement: quantity } },
                    });
                }
                newTotalStock = await this.sumVariableStock(tx, product.id);
                break;
            }
            case ProductType.WHOLESALE_SINGLE: {
                const updated = await tx.wholesaleSingleProduct.update({
                    where: { productId: product.id },
                    data: { stock: { decrement: quantity } },
                    select: { stock: true },
                });
                newTotalStock = updated.stock;
                break;
            }
            case ProductType.WHOLESALE_VARIABLE: {
                if (variantId) {
                    await tx.wholesaleProductVariant.update({
                        where: { id: variantId },
                        data: { stock: { decrement: quantity } },
                    });
                }
                newTotalStock = await this.sumWholesaleVariableStock(tx, product.id);
                break;
            }
            default:
                return;
        }

        await this.syncStockStatus(tx, product.id, newTotalStock);
    }

    /**
     * Increments stock for any product type and syncs OUT_OF_STOCK status
     * atomically within the caller's transaction.
     */
    async restoreStock(
        tx: any,
        item: { productId: string; variantId: string | null; quantity: number; stockRestored: boolean },
    ): Promise<void> {
        if (item.stockRestored) return;

        const product = await tx.product.findFirst({
            where: { OR: [{ productId: item.productId }, { id: item.productId }] },
            select: { id: true, productType: true },
        });
        if (!product) return;

        let newTotalStock: number;

        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const updated = await tx.singleProduct.update({
                    where: { productId: product.id },
                    data: { stock: { increment: item.quantity } },
                    select: { stock: true },
                });
                newTotalStock = updated.stock;
                break;
            }
            case ProductType.VARIABLE: {
                if (item.variantId) {
                    await tx.productVariant.update({
                        where: { id: item.variantId },
                        data: { stock: { increment: item.quantity } },
                    });
                }
                newTotalStock = await this.sumVariableStock(tx, product.id);
                break;
            }
            case ProductType.WHOLESALE_SINGLE: {
                const updated = await tx.wholesaleSingleProduct.update({
                    where: { productId: product.id },
                    data: { stock: { increment: item.quantity } },
                    select: { stock: true },
                });
                newTotalStock = updated.stock;
                break;
            }
            case ProductType.WHOLESALE_VARIABLE: {
                if (item.variantId) {
                    await tx.wholesaleProductVariant.update({
                        where: { id: item.variantId },
                        data: { stock: { increment: item.quantity } },
                    });
                }
                newTotalStock = await this.sumWholesaleVariableStock(tx, product.id);
                break;
            }
            default:
                return;
        }

        await this.syncStockStatus(tx, product.id, newTotalStock);
    }

    /**
     * Transitions APPROVED → OUT_OF_STOCK when stock falls below the sellable
     * threshold, and OUT_OF_STOCK → APPROVED when it recovers.
     *
     * Threshold:
     *   - Retail (SINGLE, VARIABLE):              1  — unsellable only when stock = 0
     *   - Wholesale (WHOLESALE_SINGLE/VARIABLE):  MOQ — unsellable when stock < MOQ
     *     because no buyer can satisfy the minimum order quantity
     *
     * Called by SellerProductsService after manual stock edits where the
     * stock update and total computation are already handled by the caller.
     */
    async syncStockStatus(tx: any, productId: string, newTotalStock: number): Promise<void> {
        const product = await tx.product.findUnique({
            where: { id: productId },
            select: {
                status: true,
                productType: true,
                wholesaleSingleProduct: { select: { minimumOrderQuantity: true } },
                wholesaleVariableProduct: { select: { minimumOrderQuantity: true } },
            },
        });
        if (!product) return;

        const threshold = this.resolveStockThreshold(product);

        if (newTotalStock < threshold && product.status === ProductStatus.APPROVED) {
            await tx.product.update({
                where: { id: productId },
                data: { status: ProductStatus.OUT_OF_STOCK },
            });
            // Delay 1s to ensure TX commits before processor reads DB
            await this.cartValidationQueue.add('product-out-of-stock', { productId }, { delay: 1000 });
        } else if (newTotalStock >= threshold && product.status === ProductStatus.OUT_OF_STOCK) {
            await tx.product.update({
                where: { id: productId },
                data: { status: ProductStatus.APPROVED },
            });
            await this.cartValidationQueue.add('product-restocked', { productId }, { delay: 1000 });
        }
    }

    // ─── Private Helpers ─────────────────────────────────────────────────────

    /**
     * Returns the minimum stock level at which the product is considered sellable.
     * Below this threshold the product is OUT_OF_STOCK from the buyer's perspective.
     */
    private resolveStockThreshold(product: {
        productType: ProductType;
        wholesaleSingleProduct: { minimumOrderQuantity: number } | null;
        wholesaleVariableProduct: { minimumOrderQuantity: number } | null;
    }): number {
        switch (product.productType) {
            case ProductType.WHOLESALE_SINGLE:
                return product.wholesaleSingleProduct?.minimumOrderQuantity ?? 1;
            case ProductType.WHOLESALE_VARIABLE:
                return product.wholesaleVariableProduct?.minimumOrderQuantity ?? 1;
            default:
                return 1;
        }
    }

    private async sumVariableStock(tx: any, productId: string): Promise<number> {
        const vp = await tx.variableProduct.findFirst({
            where: { productId },
            select: { id: true },
        });
        if (!vp) return 0;
        const variants = await tx.productVariant.findMany({
            where: { variableProductId: vp.id },
            select: { stock: true },
        });
        return variants.reduce((sum: number, v: { stock: number }) => sum + v.stock, 0);
    }

    private async sumWholesaleVariableStock(tx: any, productId: string): Promise<number> {
        const wvp = await tx.wholesaleVariableProduct.findFirst({
            where: { productId },
            select: { id: true },
        });
        if (!wvp) return 0;
        const variants = await tx.wholesaleProductVariant.findMany({
            where: { wholesaleVariableProductId: wvp.id },
            select: { stock: true },
        });
        return variants.reduce((sum: number, v: { stock: number }) => sum + v.stock, 0);
    }
}
