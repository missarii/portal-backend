import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CancelledBy,
  DeliveryMode,
  PaymentMethod,
  ProductType,
  OrderItemStatus,
  OrderStatus,
  OrderEventType,
  WholesaleDiscountType,
} from '@prisma/client';
import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ProductStockService } from '../../products/stock/product-stock.service';
import { CartValidationService } from '../../cart/services/cart-validation.service';
import { OrderIdGeneratorService } from './order-id-generator.service';
import { PlaceOrderDto } from '../dto/place-order.dto';
import { CancelItemDto } from '../dto/cancel-item.dto';
import { ListOrdersDto, OrderTab } from '../dto/list-orders.dto';
import {
  orderStatusDescription,
  computeEstimatedDelivery,
} from '../utils/order-status.util';
import { OrderEmailsService } from '../buyer/order-emails.service';
import { SellerOrderEmailsService } from '../../seller-orders/services/seller-order-emails.service';
import { OrderNotificationQueueService } from '../notifications/services/order-notification-queue.service';

const CART_PRODUCT_INCLUDE = {
  images: {
    orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
    take: 1,
    include: { mediaFile: { select: { s3Url: true, thumbnailUrl: true, s3Key: true, isPublic: true } } },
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
      packageWeight: true,
      sellerSku: true,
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
          packageWeight: true,
          sellerSku: true,
          isEnabled: true,
          status: true,
          hasCustomInfo: true,
          customFreeItems: true,
          level1Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
              },
            },
          },
          level2Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
              },
            },
          },
          level3Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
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
      sellerSku: true,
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
          sellerSku: true,
          status: true,
          level1Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
              },
            },
          },
          level2Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
              },
            },
          },
          level3Option: {
            select: {
              name: true,
              variantLevel: { select: { name: true } },
              images: {
                orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] as any,
                take: 1,
                select: { mediaFile: { select: { s3Url: true } } },
              },
            },
          },
        },
      },
    },
  },
  categoryLevel3: {
    select: { id: true, name: true },
  },
} as const;

const TERMINAL_STATUSES = new Set([
  OrderStatus.CANCELLED,
  OrderStatus.EXPIRED,
  OrderStatus.REJECTED,
  OrderStatus.DELIVERY_FAILED,
]);

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly idGenerator: OrderIdGeneratorService,
    private readonly productStock: ProductStockService,
    private readonly cartValidation: CartValidationService,
    private readonly orderEmailsService: OrderEmailsService,
    private readonly orderNotifications: OrderNotificationQueueService,
    private readonly sellerOrderEmailsService: SellerOrderEmailsService,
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
  private get acceptDeadlineHours(): number {
    return Number(this.config.get<string>('SELLER_ACCEPT_HOURS', '24'));
  }

  private computeShippingFee(
    items: { packageWeight: number; quantity: number }[],
  ): number {
    const totalWeight = items.reduce(
      (s, i) => s + i.packageWeight * i.quantity,
      0,
    );
    const extraKgs = Math.ceil(
      Math.max(0, totalWeight - this.shippingBaseWeightKg),
    );
    return this.shippingBaseFee + extraKgs * this.shippingPerKgFee;
  }

  private estimatedDelivery(status: any, createdAt: Date) {
    return computeEstimatedDelivery(
      status,
      createdAt,
      Number(this.config.get('SELLER_ACCEPT_DAYS', '1')),
      Number(this.config.get('SELLER_SHIP_DAYS', '3')),
      Number(this.config.get('DELIVERY_DAYS', '3')),
    );
  }

  async getPurchaseDetail(userId: string, purchaseId: string) {
    const purchase = await this.prisma.purchase.findFirst({
      where: {
        OR: [
          { id: purchaseId },
          { purchaseId: purchaseId },
          { purchaseNumber: purchaseId },
        ],
        userId,
      },
      include: {
        deliveryAddress: {
          select: {
            contactName: true,
            contactNumber: true,
            addressLine1: true,
            addressLine2: true,
            city: { select: { name: true } },
            district: { select: { name: true } },
            province: { select: { name: true } },
          },
        },
        pickupPoint: {
          select: {
            name: true,
            address: true,
            phoneNumbers: true,
            googleMapsUrl: true,
          },
        },
        orders: {
          include: {
            seller: {
              select: {
                id: true,
                store: {
                  select: { storeName: true, storeId: true, logo: true },
                },
              },
            },
            items: true,
            trackingEvents: {
              orderBy: { happenedAt: 'desc' as const },
              take: 1,
            },
          },
          orderBy: { createdAt: 'asc' as const },
        },
      },
    });
    if (!purchase) throw new NotFoundException('Purchase not found');

    const p = purchase as any;
    return {
      id: p.id,
      purchaseId: p.purchaseId,
      deliveryMode: p.deliveryMode,
      paymentMethod: p.paymentMethod,
      paymentStatus: p.paymentStatus,
      contactNumber: p.contactNumber,
      subtotal: Number(p.subtotal),
      shippingTotal: Number(p.shippingTotal),
      grandTotal: Number(p.grandTotal),
      createdAt: p.createdAt,
      deliveryAddress: p.deliveryAddress ?? null,
      pickupPoint: p.pickupPoint ?? null,
      orders: (p.orders ?? []).map((o: any) => this.mapOrderSummary(o)),
    };
  }

  async placeOrder(userId: string, dto: PlaceOrderDto) {
    if (dto.deliveryMode === DeliveryMode.HOME_DELIVERY) {
      if (!dto.deliveryAddressId)
        throw new BadRequestException(
          'deliveryAddressId is required for HOME_DELIVERY',
        );
    } else {
      if (!dto.pickupPointId)
        throw new BadRequestException(
          'pickupPointId is required for PICKUP_POINT',
        );
    }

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
    if (cartAny.items.length === 0)
      throw new BadRequestException('No valid cart items selected');

    const foundIds = new Set<string>(cartAny.items.map((i: any) => i.id));
    for (const id of dto.selectedCartItemIds) {
      if (!foundIds.has(id))
        throw new BadRequestException(`Cart item ${id} not found`);
    }

    const validationSummary = await this.cartValidation.validateAndApply(
      cartAny.items,
      'PLACE_ORDER',
    );
    if (validationSummary.hasChanges) {
      throw new HttpException(
        {
          statusCode: 422,
          error: 'CART_UPDATED',
          message:
            'Your cart has been updated. Please review before continuing.',
          changes: validationSummary,
        },
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (dto.deliveryAddressId) {
      const addr = await this.prisma.userAddress.findFirst({
        where: { id: dto.deliveryAddressId, userId },
      });
      if (!addr) throw new NotFoundException('Delivery address not found');
    }
    if (dto.pickupPointId) {
      const pp = await this.prisma.koombiyoPickupPoint.findFirst({
        where: { id: dto.pickupPointId, isActive: true },
      });
      if (!pp)
        throw new NotFoundException('Pickup point not found or inactive');
    }

    const productTotals = new Map<string, number>();
    for (const item of cartAny.items) {
      if (
        (item.product.productType as ProductType) ===
        ProductType.WHOLESALE_VARIABLE
      ) {
        productTotals.set(
          item.product.id,
          productTotals.get(item.product.id) ?? 0 + item.quantity,
        );
      }
    }

    const resolvedItems: Array<{
      item: any;
      sellerId: string;
      productId: string;
      variantId: string | null;
      productName: string;
      variantName: string | null;
      variantOptions: Array<{ levelName: string; value: string }> | null;
      freeItems: Array<{ name: string; quantity: number }> | null;
      sku: string | null;
      imageUrl: string | null;
      quantity: number;
      unitPrice: number;
      packageWeight: number;
      categoryLevel3Id: string | null;
    }> = [];

    for (const item of cartAny.items) {
      const combinedQty = productTotals.get(item.product.id);
      const { effectiveUnitPrice } = this.resolveEffectivePrice(
        item.product,
        item.variantId,
        item.quantity,
        combinedQty,
      );
      const packageWeight = this.resolvePackageWeight(
        item.product,
        item.variantId,
      );
      const variantName = this.resolveVariantName(item.product, item.variantId);
      const variantOptions = this.resolveVariantOptions(
        item.product,
        item.variantId,
      );
      const freeItems = this.resolveFreeItems(item.product, item.variantId);
      const sku = this.resolveSku(item.product, item.variantId);
      const mf = this.resolvePrimaryImage(item.product, item.variantId);

      resolvedItems.push({
        item,
        sellerId: item.product.seller.id,
        productId: item.product.productId ?? item.product.id,
        variantId: item.variantId ?? null,
        productName: item.product.title,
        variantName,
        variantOptions,
        freeItems,
        sku,
        imageUrl: mf?.s3Url ?? null,
        quantity: item.quantity,
        unitPrice: effectiveUnitPrice,
        packageWeight,
        categoryLevel3Id: item.product.categoryLevel3?.id ?? null,
      });
    }

    const sellerGroups = new Map<string, typeof resolvedItems>();
    for (const ri of resolvedItems) {
      if (!sellerGroups.has(ri.sellerId)) sellerGroups.set(ri.sellerId, []);
      sellerGroups.get(ri.sellerId).push(ri);
    }

    const baseFee = this.shippingBaseFee;
    const baseWeightKg = this.shippingBaseWeightKg;
    const perKgFee = this.shippingPerKgFee;
    const acceptDeadline = new Date(
      Date.now() + this.acceptDeadlineHours * 60 * 60 * 1000,
    );

    // Seller "new order" email payloads are collected inside the transaction but
    // sent AFTER it commits. Sending SMTP (slow network I/O) inside the
    // interactive transaction caused "Transaction already closed ... timeout
    // 5000 ms" PrismaClientKnownRequestError for larger carts / multi-seller
    // purchases (see POST /purchases/place).
    const sellerEmailPayloads: Array<{
      sellerId: string;
      orderId: string;
      items: Array<{
        productName: string;
        variantName: string | null;
        variantOptions: Array<{ levelName: string; value: string }> | null;
        imageUrl: string | null;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }>;
      orderData: {
        orderId: string;
        createdAt: Date;
        subtotal: number;
        shippingFee: number;
        total: number;
      };
    }> = [];

    const purchase = await this.prisma.$transaction(
      async (tx) => {
        const purchaseId = await this.idGenerator.nextPurchaseId(tx);

        const orderData: Array<{
          sellerId: string;
          orderId: string;
          subtotal: number;
          shippingFee: number;
          total: number;
          items: typeof resolvedItems;
        }> = [];

        let grandSubtotal = 0;
        let grandShipping = 0;

        for (const [sellerId, items] of sellerGroups) {
          const orderId = await this.idGenerator.nextOrderId(tx);
          const storeSubtotal = items.reduce(
            (s, i) => s + i.unitPrice * i.quantity,
            0,
          );
          const totalWeight = items.reduce(
            (s, i) => s + i.packageWeight * i.quantity,
            0,
          );
          const extraKgs = Math.ceil(Math.max(0, totalWeight - baseWeightKg));
          const shippingFee = baseFee + extraKgs * perKgFee;

          grandSubtotal += storeSubtotal;
          grandShipping += shippingFee;
          orderData.push({
            sellerId,
            orderId,
            subtotal: storeSubtotal,
            shippingFee,
            total: storeSubtotal + shippingFee,
            items,
          });
        }

        const grandTotal = grandSubtotal + grandShipping;

        const newPurchase = await tx.purchase.create({
          data: {
            purchaseId,
            userId,
            deliveryMode: dto.deliveryMode,
            paymentMethod: dto.paymentMethod,
            contactNumber: dto.contactNumber,
            deliveryAddressId: dto.deliveryAddressId ?? null,
            pickupPointId: dto.pickupPointId ?? null,
            subtotal: grandSubtotal,
            shippingTotal: grandShipping,
            grandTotal,
          },
        });

        for (const od of orderData) {
          const order = await tx.order.create({
            data: {
              orderId: od.orderId,
              trackingNumber: od.orderId,
              purchaseId: newPurchase.id,
              sellerId: od.sellerId,
              status: OrderStatus.PENDING,
              acceptDeadline,
              subtotal: od.subtotal,
              shippingFee: od.shippingFee,
              total: od.total,
            },
          });

          for (const ri of od.items) {
            await tx.orderItem.create({
              data: {
                orderId: order.id,
                productId: ri.productId,
                variantId: ri.variantId,
                productName: ri.productName,
                variantName: ri.variantName,
                variantOptions: ri.variantOptions ?? undefined,
                freeItems: ri.freeItems ?? undefined,
                sku: ri.sku,
                imageUrl: ri.imageUrl,
                quantity: ri.quantity,
                unitPrice: ri.unitPrice,
                subtotal: ri.unitPrice * ri.quantity,
                packageWeight: ri.packageWeight,
                categoryLevel3Id: ri.categoryLevel3Id,
              },
            });

            await this.productStock.deductStock(
              tx,
              ri.item.product,
              ri.variantId,
              ri.quantity,
            );
          }

          await tx.orderTrackingEvent.create({
            data: {
              orderId: order.id,
              eventType: OrderEventType.ORDER_PLACED,
              description:
                'The order has been placed successfully and is awaiting seller confirmation',
            },
          });

          sellerEmailPayloads.push({
            sellerId: od.sellerId,
            orderId: od.orderId,
            items: od.items.map((ri) => ({
              productName: ri.productName,
              variantName: ri.variantName,
              variantOptions: ri.variantOptions,
              imageUrl: ri.imageUrl,
              quantity: ri.quantity,
              unitPrice: ri.unitPrice,
              subtotal: ri.unitPrice * ri.quantity,
            })),
            orderData: {
              orderId: od.orderId,
              createdAt: newPurchase.createdAt,
              subtotal: od.subtotal,
              shippingFee: od.shippingFee,
              total: od.total,
            },
          });
        }

        await tx.cartItem.deleteMany({
          where: { id: { in: dto.selectedCartItemIds } },
        });

        return newPurchase;
      },
      {
        // Headroom for the DB work that remains inside the transaction (sequence
        // row locks, purchase/order/item inserts, stock updates). Emails are no
        // longer sent inside the TX, so this only covers real DB writes.
        maxWait: 5000,
        timeout: 20000,
      },
    );

    const purchaseDetail = await this.getPurchaseDetail(userId, purchase.id);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, fullName: true },
    });

    const buyerEmailPayloads = user?.email
      ? purchaseDetail.orders.map((order) => ({
          email: user.email,
          buyerName: user.fullName || 'Valued Customer',
          orderId: order.orderId,
          data: {
            purchaseId: purchaseDetail.purchaseId,
            createdAt: purchaseDetail.createdAt,
            deliveryMode: purchaseDetail.deliveryMode,
            paymentMethod: purchaseDetail.paymentMethod,
            contactNumber: purchaseDetail.contactNumber,
            deliveryAddress: purchaseDetail.deliveryAddress,
            pickupPoint: purchaseDetail.pickupPoint,
            orders: [order],
          },
        }))
      : [];

    // A single Redis round-trip persists all email work. SMTP runs in the
    // background and no longer contributes to checkout response time.
    await this.orderNotifications.enqueueOrderPlacedEmails(
      sellerEmailPayloads,
      buyerEmailPayloads,
    );

    return purchaseDetail;
  }

  async listOrders(userId: string, dto: ListOrdersDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const skip = (page - 1) * limit;

    const baseWhere: any = { purchase: { userId } };
    if (dto.search) {
      const words = dto.search.trim().split(/\s+/);
      baseWhere.AND = words.map((word) => ({
        OR: [
          { orderId: { contains: word, mode: 'insensitive' } },
          { trackingNumber: { contains: word, mode: 'insensitive' } },
          { purchase: { purchaseId: { contains: word, mode: 'insensitive' } } },
          {
            items: {
              some: { productName: { contains: word, mode: 'insensitive' } },
            },
          },
          {
            items: {
              some: { variantName: { contains: word, mode: 'insensitive' } },
            },
          },
          { items: { some: { sku: { contains: word, mode: 'insensitive' } } } },
          {
            seller: {
              store: { storeName: { contains: word, mode: 'insensitive' } },
            },
          },
          {
            seller: {
              store: { storeId: { contains: word, mode: 'insensitive' } },
            },
          },
        ],
      }));
    }

    const tab = dto.tab ?? OrderTab.ALL;
    const tabStatuses = this.TAB_STATUSES[tab];
    const where = tabStatuses.length
      ? { ...baseWhere, status: { in: tabStatuses } }
      : baseWhere;

    const [
      orders,
      total,
      toShipCount,
      toReceiveCount,
      deliveredCount,
      cancelledCount,
      allCount,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          seller: {
            select: {
              id: true,
              store: { select: { storeName: true, storeId: true, logo: true } },
            },
          },
          items: true,
          trackingEvents: { orderBy: { happenedAt: 'desc' }, take: 1 },
          purchase: {
            include: {
              deliveryAddress: {
                select: {
                  contactName: true,
                  contactNumber: true,
                  addressLine1: true,
                  addressLine2: true,
                  city: { select: { name: true } },
                  district: { select: { name: true } },
                  province: { select: { name: true } },
                },
              },
              pickupPoint: { select: { name: true, address: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.count({
        where: {
          ...baseWhere,
          status: { in: this.TAB_STATUSES[OrderTab.TO_SHIP] },
        },
      }),
      this.prisma.order.count({
        where: {
          ...baseWhere,
          status: { in: this.TAB_STATUSES[OrderTab.TO_RECEIVE] },
        },
      }),
      this.prisma.order.count({
        where: {
          ...baseWhere,
          status: { in: this.TAB_STATUSES[OrderTab.DELIVERED] },
        },
      }),
      this.prisma.order.count({
        where: {
          ...baseWhere,
          status: { in: this.TAB_STATUSES[OrderTab.CANCELLED] },
        },
      }),
      this.prisma.order.count({ where: baseWhere }),
    ]);

    return {
      data: orders.map((s) => this.mapOrderSummary(s as any)),
      tabCounts: {
        all: allCount,
        toShip: toShipCount,
        toReceive: toReceiveCount,
        delivered: deliveredCount,
        cancelled: cancelledCount,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    };
  }

  async getOrderDetail(userId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderId: orderId }, { orderNumber: orderId }],
        purchase: { userId },
      },
      include: {
        purchase: {
          select: {
            purchaseId: true,
            deliveryMode: true,
            paymentMethod: true,
            paymentStatus: true,
            contactNumber: true,
            deliveryAddress: {
              select: {
                contactName: true,
                contactNumber: true,
                addressLine1: true,
                addressLine2: true,
                city: { select: { name: true } },
                district: { select: { name: true } },
                province: { select: { name: true } },
              },
            },
            pickupPoint: {
              select: {
                name: true,
                address: true,
                phoneNumbers: true,
                googleMapsUrl: true,
              },
            },
          },
        },
        seller: {
          select: {
            id: true,
            store: { select: { storeName: true, storeId: true, logo: true } },
          },
        },
        items: true,
        trackingEvents: { orderBy: { happenedAt: 'asc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');

    const o = order as any;
    return {
      ...o,
      statusDescription: orderStatusDescription(o.status),
      statusUpdatedAt: o.statusUpdatedAt,
      estimatedDelivery: this.estimatedDelivery(o.status, o.createdAt),
      items: (o.items ?? []).map((i: any) => this.mapItem(i)),
    };
  }

  async cancelItem(userId: string, orderItemId: string, dto: CancelItemDto) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: orderItemId },
      include: { order: { include: { purchase: true } } },
    });
    if (!item) throw new NotFoundException('Order item not found');
    if ((item as any).order.purchase.userId !== userId)
      throw new ForbiddenException('Access denied');

    const order = (item as any).order;

    if (
      order.status !== OrderStatus.PENDING &&
      order.status !== OrderStatus.PROCESSING
    ) {
      throw new BadRequestException(
        'Items can only be cancelled while the order is PENDING or PROCESSING',
      );
    }

    if (
      item.status === OrderItemStatus.CANCELLED ||
      item.status === OrderItemStatus.REJECTED
    ) {
      throw new BadRequestException('Item is already cancelled or rejected');
    }

    await this.prisma.$transaction(async (tx) => {
      // Cancel the item
      await tx.orderItem.update({
        where: { id: orderItemId },
        data: {
          status: OrderItemStatus.CANCELLED,
          cancelledBy: CancelledBy.BUYER,
          cancellationNote: dto.reason ?? null,
        },
      });

      // Restore stock and auto-sync OUT_OF_STOCK status
      await this.productStock.restoreStock(tx, item as any);

      await tx.orderItem.update({
        where: { id: orderItemId },
        data: { stockRestored: true },
      });

      // Recalculate stored totals before potentially cancelling the order
      await this.recalculateOrderTotals(tx, order.id);

      // If all items now cancelled → cancel the order + add ORDER_CANCELLED event
      await this.checkAndCancelOrderIfEmpty(tx, order.id);
    });

    const updatedOrder = await this.prisma.order.findFirst({
      where: { id: order.id },
      include: { items: true },
    });

    const allCancelled =
      (updatedOrder as any)?.status === OrderStatus.CANCELLED;
    const hasCancelledItems = (updatedOrder as any)?.items?.some(
      (i: any) => i.status === OrderItemStatus.CANCELLED,
    );

    if (allCancelled) {
      await this.orderEmailsService.sendOrderCancelledEmail(order.id);
      await this.sellerOrderEmailsService.sendOrderCancelledToSellerEmail(order.id);
    } else if (hasCancelledItems) {
      await this.orderEmailsService.sendOrderPartiallyCancelledEmail(order.id);
      await this.sellerOrderEmailsService.sendOrderPartiallyCancelledToSellerEmail(order.id);
    }

    return { message: 'Item cancelled successfully' };
  }

  private readonly TAB_STATUSES: Record<OrderTab, OrderStatus[]> = {
    [OrderTab.ALL]: [],
    [OrderTab.TO_SHIP]: [
      OrderStatus.PENDING,
      OrderStatus.PROCESSING,
      OrderStatus.READY_TO_SHIP,
    ],
    [OrderTab.TO_RECEIVE]: [OrderStatus.SHIPPED],
    [OrderTab.DELIVERED]: [OrderStatus.DELIVERED],
    [OrderTab.CANCELLED]: [
      OrderStatus.REJECTED,
      OrderStatus.EXPIRED,
      OrderStatus.CANCELLED,
      OrderStatus.DELIVERY_FAILED,
    ],
  };

  private mapOrderSummary(s: any) {
    const isTerminal = TERMINAL_STATUSES.has(s.status);
    const allItems = (s.items ?? []).map((i: any) => this.mapItem(i));
    const displayItems = isTerminal
      ? allItems
      : allItems.filter(
          (i: any) =>
            i.status === OrderItemStatus.PENDING ||
            i.status === OrderItemStatus.ACCEPTED,
        );
    const displaySubtotal = isTerminal
      ? Number(s.subtotal)
      : displayItems.reduce(
          (sum: number, i: any) => sum + Number(i.subtotal),
          0,
        );
    const shippingFee = isTerminal
      ? Number(s.shippingFee)
      : this.computeShippingFee(
          displayItems.map((i: any) => ({
            packageWeight: Number(i.packageWeight ?? 0),
            quantity: i.quantity,
          })),
        );

    return {
      id: s.id,
      orderId: s.orderId,
      trackingNumber: s.trackingNumber ?? s.orderId,
      status: s.status,
      statusDescription: orderStatusDescription(s.status),
      statusUpdatedAt: s.statusUpdatedAt,
      estimatedDelivery: this.estimatedDelivery(s.status, s.createdAt),
      acceptDeadline: s.acceptDeadline,
      shipByDeadline: s.shipByDeadline,
      seller: s.seller,
      purchase: s.purchase,
      items: displayItems,
      latestTrackingEvent: s.trackingEvents?.[0] ?? null,
      subtotal: displaySubtotal,
      shippingFee,
      total: displaySubtotal + shippingFee,
      cancelledBy: s.cancelledBy,
      cancellationNote: s.cancellationNote,
    };
  }

  private mapItem(i: any) {
    return {
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      variant: i.variantId
        ? {
            id: i.variantId,
            variantName: i.variantName,
            options:
              (i.variantOptions as Array<{
                levelName: string;
                value: string;
              }>) ?? [],
          }
        : null,
      freeItems:
        (i.freeItems as Array<{ name: string; quantity: number }>) ?? null,
      sku: i.sku,
      imageUrl: i.imageUrl,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      subtotal: Number(i.subtotal),
      packageWeight: Number(i.packageWeight ?? 0),
      status: i.status,
      cancelledBy: i.cancelledBy,
      cancellationNote: i.cancellationNote,
    };
  }

  async recalculateOrderTotals(tx: any, orderId: string) {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { purchaseId: true },
    });

    const items = await tx.orderItem.findMany({
      where: { orderId },
      select: {
        status: true,
        unitPrice: true,
        quantity: true,
        packageWeight: true,
      },
    });

    const activeItems = items.filter(
      (i: any) =>
        i.status !== OrderItemStatus.CANCELLED &&
        i.status !== OrderItemStatus.REJECTED,
    );

    const newSubtotal = activeItems.reduce(
      (s: number, i: any) => s + Number(i.unitPrice) * Number(i.quantity),
      0,
    );
    const newShippingFee =
      activeItems.length > 0
        ? this.computeShippingFee(
            activeItems.map((i: any) => ({
              packageWeight: Number(i.packageWeight ?? 0),
              quantity: Number(i.quantity),
            })),
          )
        : 0;
    const newTotal = newSubtotal + newShippingFee;

    await tx.order.update({
      where: { id: orderId },
      data: {
        subtotal: newSubtotal,
        shippingFee: newShippingFee,
        total: newTotal,
      },
    });

    // Recompute purchase-level totals by summing all orders
    const allOrders = await tx.order.findMany({
      where: { purchaseId: order.purchaseId },
      select: { id: true, subtotal: true, shippingFee: true },
    });

    let grandSubtotal = 0;
    let grandShipping = 0;
    for (const s of allOrders) {
      grandSubtotal += s.id === orderId ? newSubtotal : Number(s.subtotal);
      grandShipping +=
        s.id === orderId ? newShippingFee : Number(s.shippingFee);
    }

    await tx.purchase.update({
      where: { id: order.purchaseId },
      data: {
        subtotal: grandSubtotal,
        shippingTotal: grandShipping,
        grandTotal: grandSubtotal + grandShipping,
      },
    });
  }

  async checkAndCancelOrderIfEmpty(tx: any, orderId: string) {
    const allItems = await tx.orderItem.findMany({
      where: { orderId },
      select: { status: true },
    });

    const active = allItems.filter(
      (i: any) =>
        i.status !== OrderItemStatus.CANCELLED &&
        i.status !== OrderItemStatus.REJECTED,
    );

    if (active.length === 0) {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          statusUpdatedAt: new Date(),
          cancelledBy: CancelledBy.BUYER,
        },
      });
      await tx.orderTrackingEvent.create({
        data: {
          orderId,
          eventType: OrderEventType.ORDER_CANCELLED,
          description:
            'This order has been cancelled and will no longer be processed',
        },
      });
    }
  }

  async restoreStock(
    tx: any,
    item: {
      productId: string;
      variantId: string | null;
      quantity: number;
      stockRestored: boolean;
    },
  ) {
    return this.productStock.restoreStock(tx, item);
  }

  private resolveEffectivePrice(
    product: any,
    variantId: string | null,
    quantity: number,
    combinedQuantity?: number,
  ): { effectiveUnitPrice: number } {
    const now = new Date();
    switch (product.productType as ProductType) {
      case ProductType.SINGLE: {
        const sp = product.singleProduct;
        const base = Number(sp.price);
        if (sp.hasOfferPrice && sp.offerPrice) {
          const from = sp.offerValidFrom
            ? new Date(sp.offerValidFrom) <= now
            : true;
          const to = sp.offerValidTo ? new Date(sp.offerValidTo) >= now : true;
          if (from && to) return { effectiveUnitPrice: Number(sp.offerPrice) };
        }
        return { effectiveUnitPrice: base };
      }
      case ProductType.VARIABLE: {
        const v = product.variableProduct?.variants.find(
          (x: any) => x.id === variantId,
        );
        if (!v) return { effectiveUnitPrice: 0 };
        const base = Number(v.price);
        if (v.offerPrice) {
          const from = v.offerValidFrom
            ? new Date(v.offerValidFrom) <= now
            : true;
          const to = v.offerValidTo ? new Date(v.offerValidTo) >= now : true;
          if (from && to) return { effectiveUnitPrice: Number(v.offerPrice) };
        }
        return { effectiveUnitPrice: base };
      }
      case ProductType.WHOLESALE_SINGLE: {
        const wsp = product.wholesaleSingleProduct;
        return {
          effectiveUnitPrice: this.computeWholesaleTierPrice(
            wsp.discountType,
            wsp.priceTiers as any[],
            quantity,
          ),
        };
      }
      case ProductType.WHOLESALE_VARIABLE: {
        const wvp = product.wholesaleVariableProduct;
        return {
          effectiveUnitPrice: this.computeWholesaleTierPrice(
            wvp.discountType,
            wvp.priceTiers as any[],
            combinedQuantity ?? quantity,
          ),
        };
      }
      default:
        return { effectiveUnitPrice: 0 };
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
      const applicable = tiers.filter(
        (t: any) => Number(t.minCartons) <= quantity,
      );
      const tier = applicable.length
        ? applicable[applicable.length - 1]
        : tiers[0];
      return Number(tier?.finalCartonPrice ?? tier?.cartonPrice ?? 0);
    }
    const applicable = tiers.filter(
      (t: any) => Number(t.minQuantity) <= quantity,
    );
    const tier = applicable.length
      ? applicable[applicable.length - 1]
      : tiers[0];
    return Number(tier?.finalUnitPrice ?? tier?.unitPrice ?? 0);
  }

  private resolvePackageWeight(product: any, variantId: string | null): number {
    switch (product.productType as ProductType) {
      case ProductType.SINGLE:
        return Number(product.singleProduct?.packageWeight ?? 0);
      case ProductType.VARIABLE: {
        const v = product.variableProduct?.variants.find(
          (x: any) => x.id === variantId,
        );
        return Number(v?.packageWeight ?? 0);
      }
      case ProductType.WHOLESALE_SINGLE:
        return Number(product.wholesaleSingleProduct?.packageWeight ?? 0);
      case ProductType.WHOLESALE_VARIABLE: {
        const v = product.wholesaleVariableProduct?.variants.find(
          (x: any) => x.id === variantId,
        );
        return Number(v?.packageWeight ?? 0);
      }
      default:
        return 0;
    }
  }

  private resolvePrimaryImage(
    product: any,
    variantId: string | null,
  ): { s3Url: string } | null {
    if (variantId) {
      const variants =
        product.variableProduct?.variants ??
        product.wholesaleVariableProduct?.variants ??
        [];
      const variant = variants.find((v: any) => v.id === variantId);
      if (variant) {
        for (const opt of [
          variant.level1Option,
          variant.level2Option,
          variant.level3Option,
        ]) {
          const mf = opt?.images?.[0]?.mediaFile;
          if (mf) return mf;
        }
      }
    }
    return product.images?.[0]?.mediaFile ?? null;
  }

  private resolveFreeItems(
    product: any,
    variantId: string | null,
  ): Array<{ name: string; quantity: number }> | null {
    if (variantId) {
      const variants =
        product.variableProduct?.variants ??
        product.wholesaleVariableProduct?.variants ??
        [];
      const variant = variants.find((v: any) => v.id === variantId);
      if (variant?.hasCustomInfo && variant.customFreeItems) {
        return variant.customFreeItems as Array<{
          name: string;
          quantity: number;
        }>;
      }
    }
    return (
      (product.freeItems as Array<{ name: string; quantity: number }>) ?? null
    );
  }

  private resolveVariantOptions(
    product: any,
    variantId: string | null,
  ): Array<{ levelName: string; value: string }> | null {
    if (!variantId) return null;
    const variants =
      product.variableProduct?.variants ??
      product.wholesaleVariableProduct?.variants ??
      [];
    const v = variants.find((x: any) => x.id === variantId);
    if (!v) return null;
    return [v.level1Option, v.level2Option, v.level3Option]
      .filter(Boolean)
      .map((opt: any) => ({
        levelName: opt.variantLevel.name,
        value: opt.name,
      }));
  }

  private resolveVariantName(
    product: any,
    variantId: string | null,
  ): string | null {
    if (!variantId) return null;
    switch (product.productType as ProductType) {
      case ProductType.VARIABLE:
        return (
          product.variableProduct?.variants.find((x: any) => x.id === variantId)
            ?.variantName ?? null
        );
      case ProductType.WHOLESALE_VARIABLE:
        return (
          product.wholesaleVariableProduct?.variants.find(
            (x: any) => x.id === variantId,
          )?.variantName ?? null
        );
      default:
        return null;
    }
  }

  private resolveSku(product: any, variantId: string | null): string | null {
    switch (product.productType as ProductType) {
      case ProductType.SINGLE:
        return product.singleProduct?.sellerSku ?? null;
      case ProductType.VARIABLE: {
        const v = product.variableProduct?.variants.find(
          (x: any) => x.id === variantId,
        );
        return v?.sellerSku ?? null;
      }
      case ProductType.WHOLESALE_SINGLE:
        return product.wholesaleSingleProduct?.sellerSku ?? null;
      case ProductType.WHOLESALE_VARIABLE: {
        const v = product.wholesaleVariableProduct?.variants.find(
          (x: any) => x.id === variantId,
        );
        return v?.sellerSku ?? null;
      }
      default:
        return null;
    }
  }
}
