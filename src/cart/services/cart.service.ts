import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProductStatus, ProductType, WholesaleDiscountType, CartItemHiddenReason } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { WishlistService } from '../../wishlist/services/wishlist.service';
import { CartValidationService } from './cart-validation.service';
import { AddCartItemDto, UpdateCartItemDto, CheckoutPreviewDto, BulkAddCartItemsDto, CheckoutUpdateQuantityDto } from '../dto/cart.dto';

// ─── Prisma include for cart product resolution ───────────────────────────────

const CART_PRODUCT_INCLUDE = {
    images: {
        where: { isPrimary: true },
        take: 1,
        include: {
            mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
        },
    },
    seller: {
        select: {
            id: true,
            store: {
                select: {
                    storeId: true,
                    storeName: true,
                    logo: true,
                    isHolidayMode: true,
                },
            },
        },
    },
    singleProduct: {
        select: {
            price: true,
            hasOfferPrice: true,
            offerPrice: true,
            offerValidFrom: true,
            offerValidTo: true,
            stock: true,
            hasPurchaseLimit: true,
            purchaseLimit: true,
            packageWeight: true,
        },
    },
    variableProduct: {
        include: {
            variants: {
                select: {
                    id: true,
                    variantName: true,
                    price: true,
                    offerPrice: true,
                    offerValidFrom: true,
                    offerValidTo: true,
                    stock: true,
                    purchaseLimit: true,
                    packageWeight: true,
                    isEnabled: true,
                    status: true,
                    level1Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
                    level2Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
                    level3Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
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
                                where: { isPrimary: true },
                                take: 1,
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
        select: {
            discountType: true,
            priceTiers: true,
            minimumOrderQuantity: true,
            stock: true,
            packageWeight: true,
        },
    },
    wholesaleVariableProduct: {
        include: {
            variants: {
                select: {
                    id: true,
                    variantName: true,
                    availability: true,
                    stock: true,
                    packageWeight: true,
                    status: true,
                    level1Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
                    level2Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
                    level3Option: {
                        select: {
                            name: true,
                            variantLevel: { select: { name: true } },
                            images: {
                                where: { isPrimary: true },
                                take: 1,
                                select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
                            },
                        },
                    },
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
                                where: { isPrimary: true },
                                take: 1,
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
};

// ─── Platform-level quantity caps ────────────────────────────────────────────

const RETAIL_MAX_QUANTITY = 15;
const WHOLESALE_MAX_QUANTITY = 1000;

// ─── Service ─────────────────────────────────────────────────────────────────

@Injectable()
export class CartService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
        private readonly wishlistService: WishlistService,
        private readonly cartValidation: CartValidationService,
    ) {}

    private get shippingBaseFee(): number {
        return Number(this.config.get<string>('SHIPPING_BASE_FEE', '50'));
    }

    private get shippingPerKgFee(): number {
        return Number(this.config.get<string>('SHIPPING_FEE_PER_KG', '30'));
    }

    private get shippingBaseWeightKg(): number {
        return Number(this.config.get<string>('SHIPPING_BASE_WEIGHT_KG', '1'));
    }

    private get sellerAcceptDays(): number {
        return Number(this.config.get<string>('SELLER_ACCEPT_DAYS', '1'));
    }

    private get sellerShipDays(): number {
        return Number(this.config.get<string>('SELLER_SHIP_DAYS', '3'));
    }

    private get deliveryDays(): number {
        return Number(this.config.get<string>('DELIVERY_DAYS', '3'));
    }

    // ─── Public API ──────────────────────────────────────────────────────────

    // Expose for CartController (used by /changes endpoints)
    async findCart(userId: string) {
        return this.prisma.cart.findUnique({ where: { userId }, select: { id: true } });
    }

    async getCart(userId: string) {
        const cart = await this.prisma.cart.findUnique({
            where: { userId },
            include: {
                items: {
                    where: { isHidden: false },   // only show active items
                    include: { product: { include: CART_PRODUCT_INCLUDE } },
                    orderBy: { addedAt: 'asc' },
                },
            },
        });

        const cartId = (cart as any)?.id;
        const allActiveItems = (cart as any)?.items ?? [];

        // Quick check: catch items that BullMQ hasn't processed yet (race window)
        const toHide = this.cartValidation.quickCheckItems(allActiveItems);
        if (toHide.length > 0) {
            const summaryForLog = { removed: { unavailable: [] as any[], holidayMode: [] as any[], outOfStock: [] as any[], variantUnavailable: [] as any[] }, updated: { quantityReduced: [], priceIncreased: [], priceDecreased: [] }, flagged: { belowMOQ: [] }, hasChanges: true };
            await this.prisma.$transaction(
                toHide.map(h => this.prisma.cartItem.update({
                    where: { id: h.id },
                    data: { isHidden: true, hiddenReason: h.reason },
                })),
            );
            for (const h of toHide) {
                const item = allActiveItems.find((i: any) => i.id === h.id);
                const base = { cartItemId: h.id, productTitle: item?.product?.title ?? '', productImage: null, variantName: null, storeName: item?.product?.seller?.store?.storeName ?? null };
                if (h.reason === CartItemHiddenReason.STORE_ON_HOLIDAY) summaryForLog.removed.holidayMode.push(base);
                else if (h.reason === CartItemHiddenReason.OUT_OF_STOCK) summaryForLog.removed.outOfStock.push(base);
                else if (h.reason === CartItemHiddenReason.VARIANT_UNAVAILABLE) summaryForLog.removed.variantUnavailable.push(base);
                else summaryForLog.removed.unavailable.push(base);
            }
            if (cartId) await this.cartValidation.createLog(cartId, summaryForLog as any, 'GET_CART');
        }

        // Only render items that survived the quick check
        const hiddenIds = new Set(toHide.map(h => h.id));
        const items = allActiveItems.filter((i: any) => !hiddenIds.has(i.id));

        // For WHOLESALE_VARIABLE: tier price depends on combined quantity of ALL
        // variants of the same product. Pre-compute per-product totals.
        const wsVarTotals = new Map<string, number>();
        for (const item of items) {
            if (item.product.productType === ProductType.WHOLESALE_VARIABLE) {
                wsVarTotals.set(
                    item.product.id,
                    (wsVarTotals.get(item.product.id) ?? 0) + item.quantity,
                );
            }
        }

        const mapped = items.map((item: any) => {
            const combinedQty =
                item.product.productType === ProductType.WHOLESALE_VARIABLE
                    ? wsVarTotals.get(item.product.id)
                    : undefined;
            return this.mapCartItem(item, combinedQty);
        });

        const activeItems = mapped;

        // Check for unread change logs — split by screen type for the UI
        const { hasAvailabilityChanges, hasOrderChanges } = cartId
            ? await this.cartValidation.hasUnreadChanges(cartId)
            : { hasAvailabilityChanges: false, hasOrderChanges: false };

        // Group by seller store
        const storeMap = new Map<string, any>();
        for (const item of activeItems) {
            const { id: sellerId, storeName, storeId, logo } = item.product.seller;
            if (!storeMap.has(sellerId)) {
                storeMap.set(sellerId, { sellerId, storeName, storeId, logo, items: [] });
            }
            storeMap.get(sellerId).items.push(item);
        }

        // Within each store, group WHOLESALE_VARIABLE items by product so all
        // variants appear nested under one product entry instead of repeating
        // the product object per row.
        const stores = Array.from(storeMap.values()).map(store => {
            const regularItems: any[] = [];
            const wsVarGroups = new Map<string, any>();

            for (const item of store.items) {
                if (item.product.productType !== ProductType.WHOLESALE_VARIABLE) {
                    regularItems.push(item);
                    continue;
                }

                const productId = item.product.id;
                if (!wsVarGroups.has(productId)) {
                    wsVarGroups.set(productId, {
                        productType: ProductType.WHOLESALE_VARIABLE,
                        product: item.product,
                        minimumQuantity: item.minimumQuantity,
                        maximumQuantity: null,
                        stock: null,
                        wholesaleprice: item.wholesaleprice,
                        combinedQuantity: item.pricing.combinedQuantity,
                        combinedTotalPrice: 0,
                        variants: [],
                    });
                }

                const group = wsVarGroups.get(productId);
                group.combinedTotalPrice += item.pricing.totalPrice;
                group.variants.push({
                    cartItemId: item.id,
                    quantity: item.quantity,
                    addedAt: item.addedAt,
                    variant: item.variant,
                    pricing: {
                        effectiveUnitPrice: item.pricing.effectiveUnitPrice,
                        totalPrice: item.pricing.totalPrice,
                    },
                    packageWeight: item.packageWeight,
                    warnings: item.warnings,
                });
            }

            return {
                ...store,
                items: [...regularItems, ...Array.from(wsVarGroups.values())],
            };
        });

        return {
            shippingConfig: {
                baseFee: this.shippingBaseFee,
                baseWeightKg: this.shippingBaseWeightKg,
                perKgFee: this.shippingPerKgFee,
            },
            stores,
            totalItems: activeItems.length,
            itemCount: activeItems.reduce((sum: number, i: any) => sum + i.quantity, 0),
            hasAvailabilityChanges,
            hasOrderChanges,
        };
    }

    async addItem(userId: string, dto: AddCartItemDto) {
        const cart = await this.getOrCreateCart(userId);

        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ id: dto.productId }, { productId: dto.productId }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            include: CART_PRODUCT_INCLUDE,
        });
        if (!product) throw new NotFoundException('Product not found or not available');

        this.assertVariantProvision(product.productType, dto.variantId);

        // Manual dedup — PostgreSQL treats NULL != NULL in unique constraints
        const existing = await this.prisma.cartItem.findFirst({
            where: { cartId: cart.id, productId: product.id, variantId: dto.variantId ?? null },
        });

        const newVariantQty = (existing?.quantity ?? 0) + dto.quantity;

        // For WHOLESALE_VARIABLE: compute combined total across ALL variants of
        // this product so the MOQ check uses the real aggregate, not per-variant qty.
        let combinedQuantity: number | undefined;
        if (product.productType === ProductType.WHOLESALE_VARIABLE) {
            const allItems = await this.prisma.cartItem.findMany({
                where: { cartId: cart.id, productId: product.id },
                select: { id: true, quantity: true },
            });
            const othersTotal = allItems
                .filter(i => i.id !== existing?.id)
                .reduce((s, i) => s + i.quantity, 0);
            combinedQuantity = othersTotal + newVariantQty;
        }

        this.validateStockAndLimits(product, dto.variantId ?? null, newVariantQty, combinedQuantity);

        const snapshotPrice = this.cartValidation.resolveSnapshotPrice(product, dto.variantId ?? null);

        if (existing) {
            const updated = await this.prisma.cartItem.update({
                where: { id: existing.id },
                data: { quantity: newVariantQty },
                include: { product: { include: CART_PRODUCT_INCLUDE } },
            });
            return this.mapCartItem(updated as any, combinedQuantity);
        }

        const created = await this.prisma.cartItem.create({
            data: {
                cartId: cart.id,
                productId: product.id,
                variantId: dto.variantId ?? null,
                quantity: dto.quantity,
                snapshotPrice,
            },
            include: { product: { include: CART_PRODUCT_INCLUDE } },
        });
        return this.mapCartItem(created as any, combinedQuantity);
    }

    async addItemsBulk(userId: string, dto: BulkAddCartItemsDto) {
        const cart = await this.getOrCreateCart(userId);

        // Filter out variants the user left at 0 in the UI
        const toAdd = dto.variants.filter(v => v.quantity > 0);
        if (toAdd.length === 0) {
            throw new BadRequestException('At least one variant must have quantity greater than 0');
        }

        const product = await this.prisma.product.findFirst({
            where: {
                OR: [{ id: dto.productId }, { productId: dto.productId }],
                status: ProductStatus.APPROVED,
                availability: true,
                seller: { store: { isHolidayMode: false } },
            },
            include: CART_PRODUCT_INCLUDE,
        });
        if (!product) throw new NotFoundException('Product not found or not available');

        if ((product.productType as ProductType) !== ProductType.WHOLESALE_VARIABLE) {
            throw new BadRequestException('Bulk add is only supported for WHOLESALE_VARIABLE products');
        }

        // All existing rows in cart for this product (across all variants)
        const existingItems = await this.prisma.cartItem.findMany({
            where: { cartId: cart.id, productId: product.id },
            select: { id: true, variantId: true, quantity: true },
        });
        const existingMap = new Map(existingItems.map(i => [i.variantId ?? '', i]));

        // Compute resulting quantity per variant being added/updated
        const newQtyMap = new Map<string, number>();
        for (const v of toAdd) {
            const existing = existingMap.get(v.variantId);
            newQtyMap.set(v.variantId, (existing?.quantity ?? 0) + v.quantity);
        }

        // Combined total = new quantities for touched variants
        //                + unchanged quantities for variants not in this request
        let combinedQuantity = 0;
        for (const qty of newQtyMap.values()) combinedQuantity += qty;
        for (const existing of existingItems) {
            if (!newQtyMap.has(existing.variantId ?? '')) combinedQuantity += existing.quantity;
        }

        // MOQ validated once against combined total
        const wvp = (product as any).wholesaleVariableProduct;
        const moq = wvp?.minimumOrderQuantity ?? 1;
        const isCartonBulk = (wvp?.discountType as string)?.startsWith('CARTON_');
        if (combinedQuantity < moq) {
            throw new BadRequestException(
                isCartonBulk
                    ? `Minimum order quantity is ${moq} cartons total across all variants`
                    : `Minimum order quantity is ${moq} units total across all variants`,
            );
        }

        // Stock and availability validated per variant
        for (const v of toAdd) {
            const newQty = newQtyMap.get(v.variantId)!;
            this.validateStockAndLimits(product, v.variantId, newQty, combinedQuantity);
        }

        // Upsert all variants in a single transaction
        await this.prisma.$transaction(async tx => {
            for (const v of toAdd) {
                const existing = existingMap.get(v.variantId);
                const newQty = newQtyMap.get(v.variantId)!;
                if (existing) {
                    await tx.cartItem.update({
                        where: { id: existing.id },
                        data: { quantity: newQty },
                    });
                } else {
                    await tx.cartItem.create({
                        data: {
                            cartId: cart.id,
                            productId: product.id,
                            variantId: v.variantId,
                            quantity: v.quantity,
                        },
                    });
                }
            }
        });

        // Return all cart items for this product (all variants) with fresh combined qty
        const allItems = await this.prisma.cartItem.findMany({
            where: { cartId: cart.id, productId: product.id },
            include: { product: { include: CART_PRODUCT_INCLUDE } },
            orderBy: { addedAt: 'asc' },
        });

        const actualCombined = allItems.reduce((s, i) => s + i.quantity, 0);
        return allItems.map(item => this.mapCartItem(item as any, actualCombined));
    }

    async updateQuantity(userId: string, itemId: string, dto: UpdateCartItemDto) {
        const item = await this.findOwnedItem(userId, itemId);
        const product = await this.prisma.product.findUnique({
            where: { id: item.productId },
            include: CART_PRODUCT_INCLUDE,
        });
        if (!product) throw new NotFoundException('Product not found');

        // For WHOLESALE_VARIABLE: combined total = siblings + new qty for this variant.
        // MOQ is validated against the combined total; stock against this variant only.
        let combinedQuantity: number | undefined;
        if (product.productType === ProductType.WHOLESALE_VARIABLE) {
            const allItems = await this.prisma.cartItem.findMany({
                where: { cartId: item.cartId, productId: item.productId },
                select: { id: true, quantity: true },
            });
            const othersTotal = allItems
                .filter(i => i.id !== itemId)
                .reduce((s, i) => s + i.quantity, 0);
            combinedQuantity = othersTotal + dto.quantity;
        }

        this.validateStockAndLimits(product, item.variantId, dto.quantity, combinedQuantity, item.quantity);

        const updated = await this.prisma.cartItem.update({
            where: { id: itemId },
            data: { quantity: dto.quantity },
            include: { product: { include: CART_PRODUCT_INCLUDE } },
        });
        return this.mapCartItem(updated as any, combinedQuantity);
    }

    async updateCheckoutQuantity(userId: string, itemId: string, dto: CheckoutUpdateQuantityDto) {
        const item = await this.findOwnedItem(userId, itemId);
        const product = await this.prisma.product.findUnique({
            where: { id: item.productId },
            include: CART_PRODUCT_INCLUDE,
        });
        if (!product) throw new NotFoundException('Product not found');

        let combinedQuantity: number | undefined;
        if (product.productType === ProductType.WHOLESALE_VARIABLE) {
            const allItems = await this.prisma.cartItem.findMany({
                where: { cartId: item.cartId, productId: item.productId },
                select: { id: true, quantity: true },
            });
            const othersTotal = allItems
                .filter(i => i.id !== itemId)
                .reduce((s, i) => s + i.quantity, 0);
            combinedQuantity = othersTotal + dto.quantity;
        }

        this.validateStockAndLimits(product, item.variantId, dto.quantity, combinedQuantity, item.quantity);

        const updated = await this.prisma.cartItem.update({
            where: { id: itemId },
            data: { quantity: dto.quantity },
            include: { product: { include: CART_PRODUCT_INCLUDE } },
        });
        return this.mapCartItem(updated as any, combinedQuantity);
    }

    async moveToWishlist(userId: string, cartItemId: string) {
        const item = await this.findOwnedItem(userId, cartItemId);

        type WishlistStatus = 'added' | 'already_in_wishlist' | 'product_unavailable';
        let wishlistStatus: WishlistStatus;
        let wishlistItemId: string | null = null;
        let addedAt: Date | null = null;

        try {
            const result = await this.wishlistService.addItem(userId, { productId: item.productId });
            wishlistStatus = 'added';
            wishlistItemId = result.wishlistItemId;
            addedAt = result.addedAt;
        } catch (e) {
            if (e instanceof ConflictException) {
                // Already in wishlist — still remove from cart
                wishlistStatus = 'already_in_wishlist';
            } else if (e instanceof NotFoundException) {
                // Product was deactivated after being added to cart — still remove from cart
                wishlistStatus = 'product_unavailable';
            } else {
                throw e;
            }
        }

        await this.prisma.cartItem.delete({ where: { id: cartItemId } });

        return {
            cartItemRemoved: true,
            wishlistStatus,
            wishlistItemId,
            productId: item.productId,
            addedAt,
        };
    }

    async removeItem(userId: string, itemId: string) {
        await this.findOwnedItem(userId, itemId);
        await this.prisma.cartItem.delete({ where: { id: itemId } });
    }

    async removeItems(userId: string, cartItemIds: string[]) {
        const cart = await this.prisma.cart.findUnique({ where: { userId } });
        if (!cart) throw new NotFoundException('Cart not found');

        // Verify all requested IDs belong to this user's cart before deleting
        const owned = await this.prisma.cartItem.findMany({
            where: { id: { in: cartItemIds }, cartId: cart.id },
            select: { id: true },
        });

        const ownedIds = new Set(owned.map(i => i.id));
        const invalid = cartItemIds.filter(id => !ownedIds.has(id));
        if (invalid.length > 0) {
            throw new BadRequestException(
                `Cart item(s) not found: ${invalid.join(', ')}`,
            );
        }

        await this.prisma.cartItem.deleteMany({
            where: { id: { in: cartItemIds }, cartId: cart.id },
        });
    }

    async clearCart(userId: string) {
        const cart = await this.prisma.cart.findUnique({ where: { userId } });
        if (!cart) return;
        await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    async getCheckoutPreview(userId: string, dto: CheckoutPreviewDto) {
        const cart = await this.prisma.cart.findUnique({
            where: { userId },
            include: {
                items: {
                    where: { id: { in: dto.selectedCartItemIds } },
                    include: { product: { include: CART_PRODUCT_INCLUDE } },
                },
            },
        });

        if (!cart) throw new BadRequestException('Cart is empty');

        const cartAny = cart as any;
        const foundIds = new Set<string>(cartAny.items.map((i: any) => i.id));
        for (const id of dto.selectedCartItemIds) {
            if (!foundIds.has(id)) throw new BadRequestException(`Cart item ${id} not found`);
        }

        if (cartAny.items.length === 0) throw new BadRequestException('No valid items selected');

        // For WHOLESALE_VARIABLE: tier depends on combined quantity of selected variants
        const productTotals = new Map<string, number>();
        for (const item of cartAny.items) {
            if (item.product.productType === ProductType.WHOLESALE_VARIABLE) {
                productTotals.set(
                    item.product.id,
                    (productTotals.get(item.product.id) ?? 0) + item.quantity,
                );
            }
        }

        const baseFee = this.shippingBaseFee;
        const baseWeightKg = this.shippingBaseWeightKg;
        const perKgFee = this.shippingPerKgFee;

        // Group by seller. WHOLESALE_VARIABLE items are further grouped by product
        // (all variants nested under one entry) — same shape as GET /cart.
        const storeMap = new Map<string, any>();
        const wsVarGroups = new Map<string, any>(); // key: sellerId:productId

        for (const item of cartAny.items) {
            const seller = item.product.seller;
            if (!storeMap.has(seller.id)) {
                storeMap.set(seller.id, {
                    sellerId: seller.id,
                    storeName: seller.store?.storeName ?? null,
                    storeId: seller.store?.storeId ?? null,
                    logo: seller.store?.logo ?? null,
                    items: [],
                });
            }
            const combinedQty =
                item.product.productType === ProductType.WHOLESALE_VARIABLE
                    ? productTotals.get(item.product.id)
                    : undefined;
            const pricing = this.resolveEffectivePrice(
                item.product,
                item.variantId,
                item.quantity,
                combinedQty,
            );
            const packageWeight = this.resolvePackageWeight(item.product, item.variantId);
            const mf = this.resolvePrimaryImage(item.product, item.variantId);
            const variantInfo = this.resolveVariantInfo(item.product, item.variantId);
            const wholesaleprice = this.resolveWholesalePricing(item.product);

            if (item.product.productType === ProductType.WHOLESALE_VARIABLE) {
                const groupKey = `${seller.id}:${item.product.id}`;
                if (!wsVarGroups.has(groupKey)) {
                    const productImage = this.resolvePrimaryImage(item.product, null);
                    wsVarGroups.set(groupKey, {
                        sellerId: seller.id,
                        productType: ProductType.WHOLESALE_VARIABLE,
                        productId: item.product.productId,
                        title: item.product.title,
                        primaryImage: productImage?.s3Url ?? null,
                        thumbnailImage: productImage?.thumbnailUrl ?? null,
                        wholesaleprice,
                        combinedQuantity: combinedQty ?? 0,
                        combinedTotalPrice: 0,
                        variants: [],
                    });
                }
                const group = wsVarGroups.get(groupKey);
                group.combinedTotalPrice += pricing.effectiveUnitPrice * item.quantity;
                group.variants.push({
                    cartItemId: item.id,
                    variantName: this.resolveVariantName(item.product, item.variantId),
                    options: variantInfo?.options ?? null,
                    quantity: item.quantity,
                    unitPrice: pricing.effectiveUnitPrice,
                    totalPrice: pricing.effectiveUnitPrice * item.quantity,
                    packageWeight,
                });
            } else {
                storeMap.get(seller.id).items.push({
                    cartItemId: item.id,
                    productId: item.product.productId,
                    productType: item.product.productType,
                    title: item.product.title,
                    primaryImage: mf?.s3Url ?? null,
                    thumbnailImage: mf?.thumbnailUrl ?? null,
                    variantName: this.resolveVariantName(item.product, item.variantId),
                    options: variantInfo?.options ?? null,
                    quantity: item.quantity,
                    unitPrice: pricing.effectiveUnitPrice,
                    originalUnitPrice: pricing.originalUnitPrice,
                    hasOffer: pricing.hasOffer,
                    totalPrice: pricing.effectiveUnitPrice * item.quantity,
                    wholesaleprice,
                    packageWeight,
                });
            }
        }

        // Append WHOLESALE_VARIABLE groups to their store's items list
        for (const group of wsVarGroups.values()) {
            storeMap.get(group.sellerId).items.push(group);
        }

        let subtotal = 0;
        let totalShipping = 0;

        const stores = Array.from(storeMap.values()).map(store => {
            let storeSubtotal = 0;
            let totalWeight = 0;
            for (const item of store.items) {
                if (item.productType === ProductType.WHOLESALE_VARIABLE) {
                    storeSubtotal += item.combinedTotalPrice;
                    totalWeight += item.variants.reduce(
                        (s: number, v: any) => s + v.packageWeight * v.quantity, 0,
                    );
                } else {
                    storeSubtotal += item.totalPrice;
                    totalWeight += item.packageWeight * item.quantity;
                }
            }
            const extraKgs = Math.ceil(Math.max(0, totalWeight - baseWeightKg));
            const shippingFee = baseFee + extraKgs * perKgFee;

            subtotal += storeSubtotal;
            totalShipping += shippingFee;

            return {
                sellerId: store.sellerId,
                storeName: store.storeName,
                storeId: store.storeId,
                logo: store.logo,
                items: store.items,
                storeSubtotal,
                totalWeight: Math.round(totalWeight * 1000) / 1000,
                shippingFee,
                storeTotal: storeSubtotal + shippingFee,
            };
        });

        const estimatedDelivery = this.computeEstimatedDelivery();
        return { stores, subtotal, totalShipping, grandTotal: subtotal + totalShipping, estimatedDelivery };
    }

    // ─── Private helpers ─────────────────────────────────────────────────────

    private async getOrCreateCart(userId: string) {
        let cart = await this.prisma.cart.findUnique({ where: { userId } });
        if (!cart) cart = await this.prisma.cart.create({ data: { userId } });
        return cart;
    }

    private async findOwnedItem(userId: string, itemId: string) {
        const cart = await this.prisma.cart.findUnique({ where: { userId } });
        if (!cart) throw new NotFoundException('Cart not found');
        const item = await this.prisma.cartItem.findFirst({
            where: { id: itemId, cartId: cart.id },
        });
        if (!item) throw new NotFoundException('Cart item not found');
        return item;
    }

    private assertVariantProvision(productType: ProductType, variantId?: string) {
        const needsVariant =
            productType === ProductType.VARIABLE ||
            productType === ProductType.WHOLESALE_VARIABLE;

        if (needsVariant && !variantId) {
            throw new BadRequestException('variantId is required for this product type');
        }
        if (!needsVariant && variantId) {
            throw new BadRequestException('variantId must not be provided for this product type');
        }
    }

    // combinedQuantity: sum of ALL variant quantities for this product in cart.
    // Used only for WHOLESALE_VARIABLE MOQ validation — the tier price is product-level
    // so MOQ applies to the total order, not per-variant.
    // oldQuantity: when provided (for updates), enables lenient MOQ validation that allows
    // increases when below MOQ to help users reach the minimum threshold.
    private validateStockAndLimits(
        product: any,
        variantId: string | null,
        quantity: number,
        combinedQuantity?: number,
        oldQuantity?: number,
    ) {
        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                if (sp.stock < quantity)
                    throw new BadRequestException(`Only ${sp.stock} units in stock`);
                if (quantity > RETAIL_MAX_QUANTITY)
                    throw new BadRequestException(
                        `Maximum ${RETAIL_MAX_QUANTITY} units per order for this product`,
                    );
                if (sp.hasPurchaseLimit && sp.purchaseLimit && quantity > sp.purchaseLimit)
                    throw new BadRequestException(
                        `Purchase limit is ${sp.purchaseLimit} units per order`,
                    );
                break;
            }
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                if (!v) throw new NotFoundException('Variant not found');
                if (!v.isEnabled) throw new BadRequestException('This variant is no longer available');
                if (v.status !== 'ACTIVE') throw new BadRequestException('This variant is not active');
                if (v.stock < quantity) throw new BadRequestException(`Only ${v.stock} units in stock`);
                if (quantity > RETAIL_MAX_QUANTITY)
                    throw new BadRequestException(
                        `Maximum ${RETAIL_MAX_QUANTITY} units per order for this product`,
                    );
                if (v.purchaseLimit && quantity > v.purchaseLimit)
                    throw new BadRequestException(`Purchase limit is ${v.purchaseLimit} units per order`);
                break;
            }
            case ProductType.WHOLESALE_SINGLE: {
                const wsp = product.wholesaleSingleProduct;
                const isCarton = (wsp.discountType as string).startsWith('CARTON_');
                const moq = wsp.minimumOrderQuantity ?? 1;
                if (quantity < moq)
                    throw new BadRequestException(
                        isCarton ? `Minimum order quantity is ${moq} cartons` : `Minimum order quantity is ${moq}`,
                    );
                if (wsp.stock < quantity)
                    throw new BadRequestException(
                        isCarton
                            ? `Only ${wsp.stock} cartons in stock`
                            : `Only ${wsp.stock} units in stock`,
                    );
                if (quantity > WHOLESALE_MAX_QUANTITY)
                    throw new BadRequestException(`Maximum ${WHOLESALE_MAX_QUANTITY} ${isCarton ? 'cartons' : 'units'} per order`);
                break;
            }
            case ProductType.WHOLESALE_VARIABLE: {
                const wvp = product.wholesaleVariableProduct;
                const v = wvp?.variants.find((x: any) => x.id === variantId);
                if (!v) throw new NotFoundException('Variant not found');
                if (!v.availability) throw new BadRequestException('This variant is not available');
                const isCarton = (wvp.discountType as string).startsWith('CARTON_');
                const moq = wvp.minimumOrderQuantity ?? 1;
                const combined = combinedQuantity ?? quantity;

                // For updates (oldQuantity provided): allow increases when below MOQ to help users reach threshold.
                // Only reject if decreasing when below MOQ. For adds (oldQuantity not provided), strict validation.
                if (oldQuantity !== undefined) {
                    const isDecreasing = quantity < oldQuantity;
                    if (isDecreasing && combined < moq)
                        throw new BadRequestException(
                            isCarton
                                ? `Minimum order quantity is ${moq} cartons total across all variants`
                                : `Minimum order quantity is ${moq} units total across all variants`,
                        );
                } else {
                    // Strict validation for adds
                    if (combined < moq)
                        throw new BadRequestException(
                            isCarton
                                ? `Minimum order quantity is ${moq} cartons total across all variants`
                                : `Minimum order quantity is ${moq} units total across all variants`,
                        );
                }

                if (v.stock < quantity)
                    throw new BadRequestException(
                        isCarton
                            ? `Only ${v.stock} cartons in stock for this variant`
                            : `Only ${v.stock} units in stock for this variant`,
                    );
                if (quantity > WHOLESALE_MAX_QUANTITY)
                    throw new BadRequestException(
                        `Maximum ${WHOLESALE_MAX_QUANTITY} ${isCarton ? 'cartons' : 'units'} per order for this variant`,
                    );
                break;
            }
        }
    }

    // combinedQuantity: for WHOLESALE_VARIABLE, the sum of all variant quantities
    // for this product. Drives the tier lookup so that buying more variants of the
    // same product unlocks better pricing just like buying more of one variant.
    private resolveEffectivePrice(
        product: any,
        variantId: string | null,
        quantity: number,
        combinedQuantity?: number,
    ): { effectiveUnitPrice: number; originalUnitPrice: number | null; hasOffer: boolean } {
        const now = new Date();

        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                const base = Number(sp.price);
                if (sp.hasOfferPrice && sp.offerPrice) {
                    const from = sp.offerValidFrom ? new Date(sp.offerValidFrom) <= now : true;
                    const to = sp.offerValidTo ? new Date(sp.offerValidTo) >= now : true;
                    if (from && to)
                        return { effectiveUnitPrice: Number(sp.offerPrice), originalUnitPrice: base, hasOffer: true };
                }
                return { effectiveUnitPrice: base, originalUnitPrice: null, hasOffer: false };
            }
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                if (!v) return { effectiveUnitPrice: 0, originalUnitPrice: null, hasOffer: false };
                const base = Number(v.price);
                if (v.offerPrice) {
                    const from = v.offerValidFrom ? new Date(v.offerValidFrom) <= now : true;
                    const to = v.offerValidTo ? new Date(v.offerValidTo) >= now : true;
                    if (from && to)
                        return { effectiveUnitPrice: Number(v.offerPrice), originalUnitPrice: base, hasOffer: true };
                }
                return { effectiveUnitPrice: base, originalUnitPrice: null, hasOffer: false };
            }
            case ProductType.WHOLESALE_SINGLE: {
                const wsp = product.wholesaleSingleProduct;
                const price = this.computeWholesaleTierPrice(
                    wsp.discountType as WholesaleDiscountType,
                    wsp.priceTiers as any[],
                    quantity,
                );
                return { effectiveUnitPrice: price, originalUnitPrice: null, hasOffer: false };
            }
            case ProductType.WHOLESALE_VARIABLE: {
                const wvp = product.wholesaleVariableProduct;
                // Tier is looked up using the COMBINED quantity of all variants of this
                // product, not just this variant's individual quantity.
                const price = this.computeWholesaleTierPrice(
                    wvp.discountType as WholesaleDiscountType,
                    wvp.priceTiers as any[],
                    combinedQuantity ?? quantity,
                );
                return { effectiveUnitPrice: price, originalUnitPrice: null, hasOffer: false };
            }
            default:
                return { effectiveUnitPrice: 0, originalUnitPrice: null, hasOffer: false };
        }
    }

    private computeWholesaleTierPrice(
        discountType: WholesaleDiscountType,
        tiers: any[],
        quantity: number,
    ): number {
        if (!tiers?.length) return 0;
        const isCarton = discountType.startsWith('CARTON_');

        if (isCarton) {
            // quantity is already in cartons — compare directly against minCartons
            const applicable = tiers.filter((t: any) => Number(t.minCartons) <= quantity);
            const tier = applicable.length ? applicable[applicable.length - 1] : tiers[0];
            // finalCartonPrice exists for CARTON_DISCOUNT_AMOUNT / CARTON_DISCOUNT_PERCENTAGE;
            // CARTON_FIXED_PRICE has no finalCartonPrice so falls back to cartonPrice.
            return Number(tier?.finalCartonPrice ?? tier?.cartonPrice ?? 0);
        }

        const applicable = tiers.filter((t: any) => Number(t.minQuantity) <= quantity);
        const tier = applicable.length ? applicable[applicable.length - 1] : tiers[0];
        return Number(tier?.finalUnitPrice ?? tier?.unitPrice ?? 0);
    }

    private resolvePackageWeight(product: any, variantId: string | null): number {
        switch (product.productType as ProductType) {
            case ProductType.SINGLE:
                return Number(product.singleProduct?.packageWeight ?? 0);
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                return Number(v?.packageWeight ?? 0);
            }
            case ProductType.WHOLESALE_SINGLE:
                return Number(product.wholesaleSingleProduct?.packageWeight ?? 0);
            case ProductType.WHOLESALE_VARIABLE: {
                const v = product.wholesaleVariableProduct?.variants.find((x: any) => x.id === variantId);
                return Number(v?.packageWeight ?? 0);
            }
            default:
                return 0;
        }
    }

    private resolveVariantName(product: any, variantId: string | null): string | null {
        if (!variantId) return null;
        switch (product.productType as ProductType) {
            case ProductType.VARIABLE:
                return (
                    product.variableProduct?.variants.find((x: any) => x.id === variantId)?.variantName ?? null
                );
            case ProductType.WHOLESALE_VARIABLE:
                return (
                    product.wholesaleVariableProduct?.variants.find((x: any) => x.id === variantId)
                        ?.variantName ?? null
                );
            default:
                return null;
        }
    }

    private resolveVariantInfo(product: any, variantId: string | null): any {
        if (!variantId) return null;

        const buildOptions = (v: any) =>
            [v.level1Option, v.level2Option, v.level3Option]
                .filter(Boolean)
                .map((opt: any) => ({ levelName: opt.variantLevel.name, value: opt.name }));

        switch (product.productType as ProductType) {
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                if (!v) return null;
                return {
                    id: v.id,
                    variantName: v.variantName,
                    options: buildOptions(v),
                    stock: v.stock,
                    isEnabled: v.isEnabled,
                    status: v.status,
                };
            }
            case ProductType.WHOLESALE_VARIABLE: {
                const wvp = product.wholesaleVariableProduct;
                const v = wvp?.variants.find((x: any) => x.id === variantId);
                if (!v) return null;
                return {
                    id: v.id,
                    variantName: v.variantName,
                    options: buildOptions(v),
                    stock: v.stock,
                    maximumQuantity: Math.min(v.stock, WHOLESALE_MAX_QUANTITY),
                    availability: v.availability,
                    status: v.status,
                };
            }
            default:
                return null;
        }
    }

    private resolveItemWarnings(product: any, variantId: string | null, quantity: number): string[] {
        const warnings: string[] = [];

        if (product.seller?.store?.isHolidayMode) {
            warnings.push('STORE_ON_HOLIDAY');
            return warnings;
        }

        if (product.status !== ProductStatus.APPROVED || !product.availability) {
            warnings.push('PRODUCT_UNAVAILABLE');
            return warnings;
        }

        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                if (sp && sp.stock < quantity) warnings.push('INSUFFICIENT_STOCK');
                break;
            }
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                if (!v || !v.isEnabled || v.status !== 'ACTIVE') {
                    warnings.push('VARIANT_UNAVAILABLE');
                } else if (v.stock < quantity) {
                    warnings.push('INSUFFICIENT_STOCK');
                }
                break;
            }
            case ProductType.WHOLESALE_SINGLE: {
                const wsp = product.wholesaleSingleProduct;
                if (wsp) {
                    if (wsp.stock < quantity) warnings.push('INSUFFICIENT_STOCK');
                    if (quantity < (wsp.minimumOrderQuantity ?? 1))
                        warnings.push('BELOW_MINIMUM_ORDER_QUANTITY');
                }
                break;
            }
            case ProductType.WHOLESALE_VARIABLE: {
                const wvp = product.wholesaleVariableProduct;
                const v = wvp?.variants.find((x: any) => x.id === variantId);
                if (!v || !v.availability) {
                    warnings.push('VARIANT_UNAVAILABLE');
                } else if (v.stock < quantity) {
                    warnings.push('INSUFFICIENT_STOCK');
                }
                // BELOW_MINIMUM_ORDER_QUANTITY warning is NOT checked here because
                // the combined total is not available in this context. The validation
                // at add/update time enforces MOQ. If items somehow drop below MOQ
                // (e.g., a sibling was removed), the warning is not raised per-item.
                break;
            }
        }

        return warnings;
    }

    private resolvePrimaryImage(
        product: any,
        variantId: string | null,
    ): { s3Url: string; thumbnailUrl: string | null } | null {
        // For variant products: try the selected variant's own option images first
        // (level1 → level2 → level3) so the buyer sees the image matching their choice.
        if (variantId) {
            const variantList =
                product.variableProduct?.variants ??
                product.wholesaleVariableProduct?.variants ??
                [];
            const variant = variantList.find((v: any) => v.id === variantId);
            if (variant) {
                for (const opt of [variant.level1Option, variant.level2Option, variant.level3Option]) {
                    if (opt?.images?.length > 0) {
                        const mf = opt.images[0].mediaFile;
                        if (mf) return { s3Url: mf.s3Url, thumbnailUrl: mf.thumbnailUrl ?? null };
                    }
                }
            }
        }

        // Fall back to product-level primary image
        if (product.images?.length > 0) {
            const mf = product.images[0].mediaFile;
            if (mf) return { s3Url: mf.s3Url, thumbnailUrl: mf.thumbnailUrl ?? null };
        }

        // Last resort: first available option image from any variant level
        const variantProduct = product.variableProduct ?? product.wholesaleVariableProduct;
        if (variantProduct?.variantLevels?.length > 0) {
            for (const level of variantProduct.variantLevels) {
                for (const opt of level.options ?? []) {
                    if (opt.images?.length > 0) {
                        const mf = opt.images[0].mediaFile;
                        if (mf) return { s3Url: mf.s3Url, thumbnailUrl: mf.thumbnailUrl ?? null };
                    }
                }
            }
        }
        return null;
    }

    private resolveMinimumQuantity(product: any): number | null {
        switch (product.productType as ProductType) {
            case ProductType.WHOLESALE_SINGLE:
                return product.wholesaleSingleProduct?.minimumOrderQuantity ?? 1;
            case ProductType.WHOLESALE_VARIABLE:
                return product.wholesaleVariableProduct?.minimumOrderQuantity ?? 1;
            default:
                return null;
        }
    }

    private resolveMaximumQuantity(product: any, variantId: string | null): number | null {
        switch (product.productType as ProductType) {
            case ProductType.SINGLE: {
                const sp = product.singleProduct;
                const purchaseCap = sp.hasPurchaseLimit && sp.purchaseLimit
                    ? sp.purchaseLimit
                    : RETAIL_MAX_QUANTITY;
                return Math.min(sp.stock, purchaseCap, RETAIL_MAX_QUANTITY);
            }
            case ProductType.VARIABLE: {
                const v = product.variableProduct?.variants.find((x: any) => x.id === variantId);
                if (!v) return null;
                const purchaseCap = v.purchaseLimit ?? RETAIL_MAX_QUANTITY;
                return Math.min(v.stock, purchaseCap, RETAIL_MAX_QUANTITY);
            }
            case ProductType.WHOLESALE_SINGLE: {
                const wsp = product.wholesaleSingleProduct;
                return Math.min(wsp.stock, WHOLESALE_MAX_QUANTITY);
            }
            case ProductType.WHOLESALE_VARIABLE:
                // Per-variant max is included inside variant.maximumQuantity in resolveVariantInfo
                return null;
            default:
                return null;
        }
    }

    private resolveWholesalePricing(product: any): { discountType: string; priceTiers: any[] } | null {
        switch (product.productType as ProductType) {
            case ProductType.WHOLESALE_SINGLE:
                return {
                    discountType: product.wholesaleSingleProduct?.discountType ?? null,
                    priceTiers: product.wholesaleSingleProduct?.priceTiers ?? [],
                };
            case ProductType.WHOLESALE_VARIABLE:
                return {
                    discountType: product.wholesaleVariableProduct?.discountType ?? null,
                    priceTiers: product.wholesaleVariableProduct?.priceTiers ?? [],
                };
            default:
                return null;
        }
    }

    private addBusinessDays(date: Date, days: number): Date {
        const result = new Date(date);
        let added = 0;
        while (added < days) {
            result.setDate(result.getDate() + 1);
            if (result.getDay() !== 0) added++; // skip Sunday only; Saturday is a working day
        }
        return result;
    }

    private computeEstimatedDelivery(): { earliest: string; latest: string } {
        const today = new Date();
        // earliest: seller accepts (1d) + carrier delivers (3d) — seller ships immediately after accepting
        // latest:   seller accepts (1d) + seller packs (3d) + carrier delivers (3d)
        const earliest = this.addBusinessDays(today, this.sellerAcceptDays + this.deliveryDays);
        const latest = this.addBusinessDays(today, this.sellerAcceptDays + this.sellerShipDays + this.deliveryDays);
        const fmt = (d: Date) => d.toISOString().slice(0, 10);
        return { earliest: fmt(earliest), latest: fmt(latest) };
    }

    // Returns stock for non-variant products (SINGLE, WHOLESALE_SINGLE).
    // For VARIABLE/WHOLESALE_VARIABLE stock is on the variant object — returns null here.
    private resolveItemStock(product: any, variantId: string | null): number | null {
        if (variantId !== null) return null;
        switch (product.productType as ProductType) {
            case ProductType.SINGLE:
                return product.singleProduct?.stock ?? null;
            case ProductType.WHOLESALE_SINGLE:
                return product.wholesaleSingleProduct?.stock ?? null;
            default:
                return null;
        }
    }

    // combinedQuantity: passed only for WHOLESALE_VARIABLE items. Included in the
    // pricing response so the frontend knows the aggregate quantity driving the tier.
    private mapCartItem(item: any, combinedQuantity?: number) {
        const { product } = item;
        const pricing = this.resolveEffectivePrice(
            product,
            item.variantId,
            item.quantity,
            combinedQuantity,
        );
        const packageWeight = this.resolvePackageWeight(product, item.variantId);
        const warnings = this.resolveItemWarnings(product, item.variantId, item.quantity);
        const mf = this.resolvePrimaryImage(product, item.variantId);
        const minimumQuantity = this.resolveMinimumQuantity(product);
        const maximumQuantity = this.resolveMaximumQuantity(product, item.variantId);
        const stock = this.resolveItemStock(product, item.variantId);
        const wholesaleprice = this.resolveWholesalePricing(product);

        return {
            id: item.id,
            quantity: item.quantity,
            minimumQuantity,
            maximumQuantity,
            stock,
            wholesaleprice,
            addedAt: item.addedAt,
            product: {
                id: product.id,
                productId: product.productId,
                productType: product.productType,
                title: product.title,
                slug: product.slug,
                primaryImage: mf?.s3Url ?? null,
                thumbnailImage: mf?.thumbnailUrl ?? null,
                availability: product.availability,
                status: product.status,
                seller: {
                    id: product.seller.id,
                    storeName: product.seller.store?.storeName ?? null,
                    storeId: product.seller.store?.storeId ?? null,
                    logo: product.seller.store?.logo ?? null,
                },
            },
            variant: this.resolveVariantInfo(product, item.variantId),
            pricing: {
                effectiveUnitPrice: pricing.effectiveUnitPrice,
                originalUnitPrice: pricing.originalUnitPrice,
                totalPrice: pricing.effectiveUnitPrice * item.quantity,
                hasOffer: pricing.hasOffer,
                ...(combinedQuantity !== undefined && { combinedQuantity }),
            },
            packageWeight,
            warnings,
        };
    }
}
