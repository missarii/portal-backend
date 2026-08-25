import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CancelledBy,
  KoombiyoVehicleType,
  OrderItemStatus,
  OrderStatus,
  OrderEventType,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../../orders/services/orders.service';
import { KoombiyoOrderService } from '../../logistics/koombiyo/orders/koombiyo-order.service';
import { KoombiyoPickupService } from '../../logistics/koombiyo/pickup/koombiyo-pickup.service';
import { KoombiyoPickupCutoffService } from '../../logistics/koombiyo/pickup/koombiyo-pickup-cutoff.service';
import { RejectItemDto } from '../dto/reject-item.dto';
import {
  ListSellerOrdersDto,
  SellerOrderDateFilter,
  SellerOrderSort,
} from '../dto/list-seller-orders.dto';
import {
  ReadyToShipDto,
  ItemAction,
  MarkReadyToShipDto,
} from '../dto/ready-to-ship.dto';
import {
  orderStatusDescription,
  computeEstimatedDelivery,
} from '../../orders/utils/order-status.util';
import { OrderEmailsService } from '../../orders/buyer/order-emails.service';
import { SellerOrderEmailsService } from './seller-order-emails.service';

const TERMINAL_STATUSES = new Set([
  OrderStatus.CANCELLED,
  OrderStatus.EXPIRED,
  OrderStatus.REJECTED,
  OrderStatus.DELIVERY_FAILED,
]);

@Injectable()
export class SellerOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly ordersService: OrdersService,
    private readonly koombiyoOrder: KoombiyoOrderService,
    private readonly koombiyoPickup: KoombiyoPickupService,
    private readonly cutoff: KoombiyoPickupCutoffService,
    private readonly orderEmailsService: OrderEmailsService,
    private readonly sellerOrderEmailsService: SellerOrderEmailsService,
  ) {}

  private computeShippingFee(
    items: { packageWeight: number; quantity: number }[],
  ): number {
    const baseFee = Number(this.config.get('SHIPPING_BASE_FEE', '50'));
    const baseWeightKg = Number(
      this.config.get('SHIPPING_BASE_WEIGHT_KG', '1'),
    );
    const perKgFee = Number(this.config.get('SHIPPING_FEE_PER_KG', '30'));
    const totalWeight = items.reduce(
      (s, i) => s + i.packageWeight * i.quantity,
      0,
    );
    const extraKgs = Math.ceil(Math.max(0, totalWeight - baseWeightKg));
    return baseFee + extraKgs * perKgFee;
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

  async listOrders(sellerId: string, dto: ListSellerOrdersDto) {
    const page = dto.page ?? 1;
    const limit = dto.limit ?? 10;
    const skip = (page - 1) * limit;

    const term = dto.search?.trim();
    const baseWhere: any = { sellerId };
    if (term) {
      baseWhere.OR = [
        { orderId: { contains: term, mode: 'insensitive' } },
        { trackingNumber: { contains: term, mode: 'insensitive' } },
        { purchase: { purchaseId: { contains: term, mode: 'insensitive' } } },
        {
          items: {
            some: { productName: { contains: term, mode: 'insensitive' } },
          },
        },
        {
          items: {
            some: { variantName: { contains: term, mode: 'insensitive' } },
          },
        },
      ];
    }

    const dateFilter = this.resolveDateFilter(dto);
    if (dateFilter) baseWhere.createdAt = dateFilter;

    if (term && term.length >= 2) {
      const exactCount = await this.prisma.order.count({
        where: { sellerId, OR: baseWhere.OR },
      });
      if (exactCount === 0) {
        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
                    SELECT DISTINCT o.id FROM orders o
                    JOIN order_items oi ON oi."orderId" = o.id
                    WHERE o."sellerId" = ${sellerId}
                      AND (
                        word_similarity(${term.toLowerCase()}, LOWER(oi."productName")) > 0.3
                        OR word_similarity(${term.toLowerCase()}, LOWER(COALESCE(oi."variantName", ''))) > 0.3
                      )
                    LIMIT 100
                `;
        if (rows.length > 0) {
          const trigramIds = rows.map((r) => r.id);
          delete baseWhere.OR;
          baseWhere.id = { in: trigramIds };
        }
      }
    }

    const where = dto.status ? { ...baseWhere, status: dto.status } : baseWhere;
    const orderBy = this.resolveOrderBy(dto.sort);

    const [
      orders,
      total,
      pendingCount,
      processingCount,
      readyToShipCount,
      shippedCount,
      deliveredCount,
      rejectedCount,
      expiredCount,
      cancelledCount,
      deliveryFailedCount,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          purchase: {
            select: {
              id: true,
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
                },
              },
              pickupPoint: { select: { name: true, address: true } },
            },
          },
          items: true,
          _count: { select: { items: true } },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.order.count({ where }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.PENDING },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.PROCESSING },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.READY_TO_SHIP },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.SHIPPED },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.DELIVERED },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.REJECTED },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.EXPIRED },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.CANCELLED },
      }),
      this.prisma.order.count({
        where: { ...baseWhere, status: OrderStatus.DELIVERY_FAILED },
      }),
    ]);

    return {
      data: orders.map((s) => this.mapOrder(s as any)),
      statusCounts: {
        PENDING: pendingCount,
        PROCESSING: processingCount,
        READY_TO_SHIP: readyToShipCount,
        SHIPPED: shippedCount,
        DELIVERED: deliveredCount,
        REJECTED: rejectedCount,
        EXPIRED: expiredCount,
        CANCELLED: cancelledCount,
        DELIVERY_FAILED: deliveryFailedCount,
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

  async getOrderDetail(sellerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderId: orderId }],
        sellerId,
      },
      include: {
        purchase: {
          select: {
            id: true,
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
        items: true,
        trackingEvents: { orderBy: { happenedAt: 'asc' } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return this.mapOrder(order as any, false);
  }

  async rejectItem(
    sellerId: string,
    orderId: string,
    itemId: string,
    dto: RejectItemDto,
  ) {
    const { order, item } = await this.loadOrderItem(sellerId, orderId, itemId);

    if (order.status !== OrderStatus.PROCESSING) {
      throw new BadRequestException(
        'Items can only be rejected while order is PROCESSING',
      );
    }
    if (item.status !== OrderItemStatus.ACCEPTED) {
      throw new BadRequestException(
        'Only ACCEPTED items can be rejected during PROCESSING',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          status: OrderItemStatus.REJECTED,
          cancelledBy: CancelledBy.SELLER,
          cancellationNote: dto.reason ?? null,
        },
      });

      await this.ordersService.restoreStock(tx, item);
      await tx.orderItem.update({
        where: { id: itemId },
        data: { stockRestored: true },
      });

      await this.ordersService.recalculateOrderTotals(tx, orderId);

      const allItems = await tx.orderItem.findMany({
        where: { orderId },
        select: { status: true },
      });
      const stillActive = allItems.filter(
        (i: any) =>
          i.status !== OrderItemStatus.CANCELLED &&
          i.status !== OrderItemStatus.REJECTED,
      );
      if (stillActive.length === 0) {
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.REJECTED,
            statusUpdatedAt: new Date(),
            cancelledBy: CancelledBy.SELLER,
          },
        });
        await tx.orderTrackingEvent.create({
          data: {
            orderId,
            eventType: OrderEventType.ORDER_REJECTED,
            description:
              'This order has been rejected and will no longer be processed',
          },
        });
      }
    });

    const allItemsAfter = await this.prisma.orderItem.findMany({
      where: { orderId },
      select: { status: true },
    });
    const stillActiveAfter = allItemsAfter.filter(
      (i: any) =>
        i.status !== OrderItemStatus.CANCELLED &&
        i.status !== OrderItemStatus.REJECTED,
    );
    if (stillActiveAfter.length === 0) {
      await this.orderEmailsService.sendOrderRejectedEmail(orderId);
      await this.sellerOrderEmailsService.sendOrderRejectedToSellerEmail(orderId);
    } else {
      await this.orderEmailsService.sendOrderPartiallyRejectedEmail(orderId);
      await this.sellerOrderEmailsService.sendOrderPartiallyRejectedToSellerEmail(orderId);
    }

    return { message: 'Item rejected' };
  }

  async confirm(sellerId: string, orderId: string, dto: ReadyToShipDto) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, sellerId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if ((order as any).status !== OrderStatus.PENDING) {
      throw new BadRequestException(
        'Order must be in PENDING state to confirm',
      );
    }

    const existingItems: any[] = (order as any).items;
    const existingItemIds = new Set(existingItems.map((i: any) => i.id));

    for (const d of dto.items) {
      if (!existingItemIds.has(d.itemId)) {
        throw new BadRequestException(
          `Item ${d.itemId} does not belong to this order`,
        );
      }
    }

    const submittedIds = new Set(dto.items.map((d) => d.itemId));
    const activeExisting = existingItems.filter(
      (i: any) => i.status !== OrderItemStatus.CANCELLED,
    );
    for (const item of activeExisting) {
      if (!submittedIds.has(item.id)) {
        throw new BadRequestException(
          `Missing decision for item "${item.productName}" (${item.id})`,
        );
      }
    }

    const hasAccepted = dto.items.some((d) => d.action === ItemAction.ACCEPT);
    const hasRejected = dto.items.some((d) => d.action === ItemAction.REJECT);
    const hasExistingCancelled = existingItems.some(
      (i: any) => i.status === OrderItemStatus.CANCELLED,
    );
    const isPartial = hasAccepted && hasRejected;
    const isMixedWithCancellations = hasAccepted && hasExistingCancelled;

    await this.prisma.$transaction(async (tx) => {
      for (const decision of dto.items) {
        if (decision.action === ItemAction.ACCEPT) {
          await tx.orderItem.update({
            where: { id: decision.itemId },
            data: { status: OrderItemStatus.ACCEPTED },
          });
        } else {
          await tx.orderItem.update({
            where: { id: decision.itemId },
            data: {
              status: OrderItemStatus.REJECTED,
              cancelledBy: CancelledBy.SELLER,
              cancellationNote: decision.reason ?? null,
            },
          });
          const item = existingItems.find((i: any) => i.id === decision.itemId);
          if (item) {
            await this.ordersService.restoreStock(tx, item);
            await tx.orderItem.update({
              where: { id: decision.itemId },
              data: { stockRestored: true },
            });
          }
        }
      }

      await this.ordersService.recalculateOrderTotals(tx, orderId);

      if (hasAccepted) {
        const shipDeadline = new Date(
          Date.now() +
            Number(this.config.get('SELLER_SHIP_DAYS', '3')) *
              24 *
              60 *
              60 *
              1000,
        );
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.PROCESSING,
            statusUpdatedAt: new Date(),
            shipByDeadline: shipDeadline,
          },
        });
        await tx.orderTrackingEvent.create({
          data: {
            orderId,
            eventType: OrderEventType.ORDER_PROCESSING,
            description:
              'The seller has accepted the order and is preparing it for shipping',
          },
        });
      } else {
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.REJECTED,
            statusUpdatedAt: new Date(),
            cancelledBy: CancelledBy.SELLER,
          },
        });
        await tx.orderTrackingEvent.create({
          data: {
            orderId,
            eventType: OrderEventType.ORDER_REJECTED,
            description:
              'This order has been rejected and will no longer be processed',
          },
        });
      }
    });

    if (hasAccepted) {
      if (isMixedWithCancellations) {
        await this.orderEmailsService.sendOrderPartiallyAcceptedWithCancellationsEmail(
          orderId,
        );
        await this.sellerOrderEmailsService.sendOrderPartiallyAcceptedWithCancellationsToSellerEmail(orderId);
      } else if (isPartial) {
        await this.orderEmailsService.sendOrderPartiallyAcceptedEmail(orderId);
        await this.sellerOrderEmailsService.sendOrderPartiallyAcceptedToSellerEmail(orderId);
      } else {
        await this.orderEmailsService.sendOrderAcceptedEmail(orderId);
        await this.sellerOrderEmailsService.sendOrderAcceptedToSellerEmail(orderId);
      }
    } else {
      await this.orderEmailsService.sendOrderRejectedEmail(orderId);
      await this.sellerOrderEmailsService.sendOrderRejectedToSellerEmail(orderId);
    }

    return {
      message: isMixedWithCancellations
        ? 'Order partially confirmed — some items accepted, some cancelled/rejected'
        : isPartial
          ? 'Order partially confirmed — some items accepted, some rejected'
          : hasAccepted
            ? 'Order confirmed — now in processing'
            : 'All items rejected — order cancelled',
      status: hasAccepted ? OrderStatus.PROCESSING : OrderStatus.REJECTED,
    };
  }

  async readyToShip(
    sellerId: string,
    orderId: string,
    vehicleType: KoombiyoVehicleType,
  ) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, sellerId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if ((order as any).status !== OrderStatus.PROCESSING) {
      throw new BadRequestException('Order must be in PROCESSING state');
    }

    const activeItems = (order as any).items.filter(
      (i: any) =>
        i.status !== OrderItemStatus.CANCELLED &&
        i.status !== OrderItemStatus.REJECTED,
    );
    if (activeItems.length === 0)
      throw new BadRequestException('No active items to ship');

    try {
      await this.cutoff.validateSellerAddress(sellerId);
    } catch (err: any) {
      throw new BadRequestException(err.message);
    }

    // Step 1: Register order with Koombiyo (dequeues waybill, calls Add Order API)
    // Must happen before marking READY_TO_SHIP so we only show that status
    // once the order is actually in Koombiyo's system.
    // On failure: order stays PROCESSING so seller can retry.
    await this.koombiyoOrder.createKoombiyoOrder(orderId, vehicleType);

    // Step 2: Mark READY_TO_SHIP — order is packed and registered with Koombiyo,
    // waiting for rider to collect. SHIPPED will be set by the Koombiyo webhook
    // when status_id 2 (Collected) or 29 (Picked) fires.
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.READY_TO_SHIP,
          statusUpdatedAt: new Date(),
        },
      });
      await tx.orderTrackingEvent.create({
        data: {
          orderId,
          eventType: OrderEventType.READY_TO_SHIP,
          description:
            'Order is packed and registered with Koombiyo — awaiting rider pickup',
        },
      });
    });

    // Step 3: Enqueue debounced pickup request (fires 15 min after last readyToShip call)
    await this.koombiyoPickup.schedulePickup(sellerId, vehicleType);

    return {
      message: 'Order registered with Koombiyo. Awaiting rider pickup.',
    };
  }

  async getPackingSlip(sellerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, sellerId },
      include: {
        purchase: {
          include: {
            deliveryAddress: {
              include: { district: true, city: true },
            },
            pickupPoint: true,
          },
        },
        seller: {
          include: {
            store: { select: { storeId: true, storeName: true } },
            addressDetails: {
              select: {
                warehouseAddressLine1: true,
                warehouseAddressLine2: true,
                warehouseContactNumber: true,
                isWarehouseSameAsBusiness: true,
                businessAddressLine1: true,
                businessAddressLine2: true,
                businessContactNumber: true,
              },
            },
          },
        },
        items: {
          where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
        },
        koombiyoOrder: true,
      },
    });

    if (!order) throw new NotFoundException('Order not found');

    const purchase = (order as any).purchase;
    const seller = (order as any).seller;
    const addressDetails = seller?.addressDetails;

    // Batch load L3 category names for items that have categoryLevel3Id
    const categoryIds = (order as any).items
      .map((i: any) => i.categoryLevel3Id)
      .filter(Boolean);

    const categories =
      categoryIds.length > 0
        ? await this.prisma.category.findMany({
            where: { id: { in: categoryIds } },
            select: { id: true, name: true },
          })
        : [];
    const categoryMap = new Map(categories.map((c: any) => [c.id, c.name]));

    // Compute parcelDescription — unique L3 category names joined by " & "
    // Falls back to product name for legacy orders without categoryLevel3Id
    const parcelDescription = [
      ...new Set(
        (order as any).items.map((i: any) =>
          i.categoryLevel3Id
            ? (categoryMap.get(i.categoryLevel3Id) ?? i.productName)
            : i.productName,
        ),
      ),
    ].join(' & ');

    // Resolve delivery target
    const isHomeDelivery = purchase?.deliveryMode === 'HOME_DELIVERY';
    const addr = purchase?.deliveryAddress;
    const pp = purchase?.pickupPoint;

    const buyerName = isHomeDelivery
      ? (addr?.contactName ?? '')
      : (pp?.name ?? '');
    const buyerPhone = isHomeDelivery
      ? (addr?.contactNumber ?? '')
      : (pp?.phoneNumbers?.[0] ?? '');
    const deliveryAddress = isHomeDelivery
      ? [addr?.addressLine1, addr?.addressLine2].filter(Boolean).join(', ')
      : (pp?.address ?? '');
    const district = isHomeDelivery
      ? (addr?.district?.name ?? '')
      : (pp?.district ?? '');
    const city = isHomeDelivery ? (addr?.city?.name ?? '') : (pp?.city ?? '');

    // Seller warehouse address
    const warehouseAddress =
      addressDetails?.isWarehouseSameAsBusiness === false
        ? [
            addressDetails?.warehouseAddressLine1,
            addressDetails?.warehouseAddressLine2,
          ]
            .filter(Boolean)
            .join(', ')
        : [
            addressDetails?.businessAddressLine1,
            addressDetails?.businessAddressLine2,
          ]
            .filter(Boolean)
            .join(', ');

    const warehousePhone =
      addressDetails?.isWarehouseSameAsBusiness === false
        ? addressDetails?.warehouseContactNumber
        : addressDetails?.businessContactNumber;

    // Koombiyo info
    const koombiyoOrder = (order as any).koombiyoOrder;

    const isCod = purchase?.paymentMethod === 'CASH_ON_DELIVERY';

    return {
      packingSlip: {
        generatedAt: new Date().toISOString(),
        parcelDescription,

        order: {
          orderId: order.orderId,
          placedAt: order.createdAt,
          status: order.status,
        },

        waybill: koombiyoOrder
          ? {
              waybillNumber: koombiyoOrder.waybillNumber,
              vehicleType: koombiyoOrder.vehicleType,
            }
          : null,

        seller: {
          storeName: seller?.store?.storeName ?? '',
          storeId: seller?.store?.storeId ?? '',
          warehouseAddress,
          warehousePhone,
        },

        buyer: {
          name: buyerName,
          contactNumber: buyerPhone,
          purchaseContactNumber: purchase?.contactNumber ?? null,
          deliveryAddress,
          district,
          city,
          deliveryMode: purchase?.deliveryMode ?? '',
        },

        items: (order as any).items.map((i: any) => ({
          productName: i.productName,
          categoryName: i.categoryLevel3Id
            ? (categoryMap.get(i.categoryLevel3Id) ?? null)
            : null,
          variantName: i.variantName ?? null,
          variantOptions: i.variantOptions ?? null,
          sku: i.sku ?? null,
          quantity: i.quantity,
          unitPrice: Number(i.unitPrice),
          subtotal: Number(i.subtotal),
          imageUrl: i.imageUrl ?? null,
        })),

        totals: {
          subtotal: Number(order.subtotal),
          shippingFee: Number(order.shippingFee),
          total: Number(order.total),
          paymentMethod: purchase?.paymentMethod ?? '',
          codAmount: isCod ? Number(order.total) : 0,
        },
      },
    };
  }

  async getWaybillLabel(
    sellerId: string,
    orderId: string,
    format: 'POD' | 'A6' | 'THERMAL' | 'DOT',
  ) {
    // Verify order belongs to this seller
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, sellerId },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (
      order.status === OrderStatus.PENDING ||
      order.status === OrderStatus.PROCESSING
    ) {
      throw new BadRequestException(
        'Waybill label is only available after the order is registered with Koombiyo (ready-to-ship)',
      );
    }

    return this.koombiyoOrder.getPodUrl(orderId, format);
  }

  private resolveDateFilter(
    dto: ListSellerOrdersDto,
  ): { gte?: Date; lte?: Date } | null {
    const now = new Date();
    const startOfDay = (d: Date) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate());

    switch (dto.dateFilter) {
      case SellerOrderDateFilter.LAST_7_DAYS:
        return { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) };
      case SellerOrderDateFilter.LAST_30_DAYS:
        return { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) };
      case SellerOrderDateFilter.LAST_90_DAYS:
        return { gte: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000) };
      case SellerOrderDateFilter.LAST_YEAR:
        return { gte: new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000) };
      case SellerOrderDateFilter.THIS_MONTH:
        return { gte: new Date(now.getFullYear(), now.getMonth(), 1) };
      case SellerOrderDateFilter.LIFETIME:
      case undefined:
        return null;
      case SellerOrderDateFilter.CUSTOM:
        return {
          ...(dto.dateFrom ? { gte: startOfDay(new Date(dto.dateFrom)) } : {}),
          ...(dto.dateTo
            ? { lte: new Date(new Date(dto.dateTo).setHours(23, 59, 59, 999)) }
            : {}),
        };
      default:
        return null;
    }
  }

  private resolveOrderBy(sort?: SellerOrderSort): any {
    switch (sort) {
      case SellerOrderSort.VALUE_LOW_TO_HIGH:
        return { total: 'asc' };
      case SellerOrderSort.VALUE_HIGH_TO_LOW:
        return { total: 'desc' };
      case SellerOrderSort.DATE_OLDEST_FIRST:
        return { createdAt: 'asc' };
      case SellerOrderSort.DATE_NEWEST_FIRST:
      default:
        return { createdAt: 'desc' };
    }
  }

  private async loadOrderItem(
    sellerId: string,
    orderId: string,
    itemId: string,
  ) {
    const order = await this.prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderId: orderId }],
        sellerId,
      },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const item = (order as any).items.find((i: any) => i.id === itemId);
    if (!item) throw new NotFoundException('Item not found in this order');

    return { order: order as any, item };
  }

  private mapOrder(order: any, filterActiveOnly = true) {
    const isTerminal = TERMINAL_STATUSES.has(order.status);
    const allItems = (order.items ?? []).map((i: any) => ({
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
    }));
    const displayItems =
      !filterActiveOnly || isTerminal
        ? allItems
        : allItems.filter(
            (i: any) =>
              i.status === OrderItemStatus.PENDING ||
              i.status === OrderItemStatus.ACCEPTED,
          );
    const displaySubtotal =
      !filterActiveOnly || isTerminal
        ? Number(order.subtotal)
        : displayItems.reduce(
            (sum: number, i: any) => sum + Number(i.subtotal),
            0,
          );
    const shippingFee =
      !filterActiveOnly || isTerminal
        ? Number(order.shippingFee)
        : this.computeShippingFee(
            displayItems.map((i: any) => ({
              packageWeight: Number(i.packageWeight ?? 0),
              quantity: i.quantity,
            })),
          );

    return {
      id: order.id,
      orderId: order.orderId,
      trackingNumber: order.trackingNumber ?? order.orderId,
      status: order.status,
      statusDescription: orderStatusDescription(order.status),
      statusUpdatedAt: order.statusUpdatedAt,
      estimatedDelivery: this.estimatedDelivery(order.status, order.createdAt),
      createdAt: order.createdAt,
      acceptDeadline: order.acceptDeadline,
      shipByDeadline: order.shipByDeadline,
      purchase: order.purchase,
      items: displayItems,
      subtotal: displaySubtotal,
      shippingFee,
      total: displaySubtotal + shippingFee,
      cancelledBy: order.cancelledBy,
      cancellationNote: order.cancellationNote,
      ...(order.trackingEvents !== undefined && {
        trackingEvents: order.trackingEvents,
      }),
    };
  }
}
