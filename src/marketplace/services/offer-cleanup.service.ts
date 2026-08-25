import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ProductType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { isOfferExpired } from '../helpers/offer.helpers';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

@Injectable()
export class OfferCleanupService {
    constructor(
        private readonly prisma: PrismaService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) {}

    // ─── Detail page: full product data, mutates in-memory after DB cleanup ──────

    async runForProduct(product: any): Promise<void> {
        const now = new Date();

        if (product.productType === ProductType.SINGLE && product.singleProduct) {
            const sp = product.singleProduct;
            if (sp.hasOfferPrice && isOfferExpired(sp.offerValidTo, now)) {
                await this.clearSingleProductOffer(product.id, sp, now);
                sp.hasOfferPrice = false;
                sp.offerPrice = null;
                sp.offerValidFrom = null;
                sp.offerValidTo = null;
                sp.discountPercentage = null;
            }
        }

        if (product.productType === ProductType.VARIABLE && product.variableProduct) {
            for (const variant of product.variableProduct.variants ?? []) {
                if (variant.offerPrice !== null && isOfferExpired(variant.offerValidTo, now)) {
                    await this.clearVariantOffer(product.id, variant, now);
                    variant.offerPrice = null;
                    variant.offerValidFrom = null;
                    variant.offerValidTo = null;
                    variant.discountPercentage = null;
                }
            }
        }
    }

    // ─── List pages: fires all cleanups in parallel, no in-memory mutation ────────
    // getOfferPrice already date-checks, so response correctness is guaranteed
    // regardless of cleanup timing.

    async runForList(products: any[]): Promise<void> {
        const now = new Date();
        const tasks: Promise<void>[] = [];

        for (const product of products) {
            if (product.productType === ProductType.SINGLE && product.singleProduct) {
                const sp = product.singleProduct;
                if (sp.id && sp.hasOfferPrice && isOfferExpired(sp.offerValidTo, now)) {
                    tasks.push(this.clearSingleProductOffer(product.id, sp, now));
                }
            }

            if (product.productType === ProductType.VARIABLE && product.variableProduct) {
                for (const variant of product.variableProduct.variants ?? []) {
                    if (variant.id && variant.offerPrice !== null && isOfferExpired(variant.offerValidTo, now)) {
                        tasks.push(this.clearVariantOffer(product.id, variant, now));
                    }
                }
            }
        }

        if (tasks.length > 0) await Promise.all(tasks);
    }

    // ─── Private cleanup writers ──────────────────────────────────────────────────

    private async clearSingleProductOffer(productId: string, sp: any, now: Date): Promise<void> {
        const result = await this.prisma.singleProduct.updateMany({
            where: { id: sp.id, hasOfferPrice: true, offerValidTo: { lt: now } },
            data: {
                hasOfferPrice: false,
                offerPrice: null,
                offerValidFrom: null,
                offerValidTo: null,
                discountPercentage: null,
            },
        });
        if (result.count > 0) {
            await this.prisma.offerAuditLog.create({
                data: {
                    productId,
                    variantId: null,
                    offerPrice: sp.offerPrice,
                    originalPrice: sp.price,
                    offerValidFrom: sp.offerValidFrom ?? null,
                    offerValidTo: sp.offerValidTo,
                    clearedBy: 'EXPIRED_ON_READ',
                },
            });
            // Offer expired → effective price increased back to base price; notify carts
            await this.cartValidationQueue.add('price-changed', { productId });
        }
    }

    private async clearVariantOffer(productId: string, variant: any, now: Date): Promise<void> {
        const result = await this.prisma.productVariant.updateMany({
            where: { id: variant.id, offerPrice: { not: null }, offerValidTo: { lt: now } },
            data: {
                offerPrice: null,
                offerValidFrom: null,
                offerValidTo: null,
                discountPercentage: null,
            },
        });
        if (result.count > 0) {
            await this.prisma.offerAuditLog.create({
                data: {
                    productId,
                    variantId: variant.id,
                    offerPrice: variant.offerPrice,
                    originalPrice: variant.price,
                    offerValidFrom: variant.offerValidFrom ?? null,
                    offerValidTo: variant.offerValidTo,
                    clearedBy: 'EXPIRED_ON_READ',
                },
            });
            // Variant offer expired → effective price increased; notify carts for this variant
            await this.cartValidationQueue.add('price-changed', { productId, variantId: variant.id });
        }
    }
}
