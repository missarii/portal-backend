import {
    Injectable,
    Logger,
    BadRequestException,
    NotFoundException,
    InternalServerErrorException,
} from '@nestjs/common';
import { DeliveryMode, KoombiyoVehicleType, PaymentMethod } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { KoombiyoHttpService } from '../http/koombiyo-http.service';
import { WaybillPoolService } from '../waybill/waybill-pool.service';

@Injectable()
export class KoombiyoOrderService {
    private readonly logger = new Logger(KoombiyoOrderService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly koombiyo: KoombiyoHttpService,
        private readonly waybillPool: WaybillPoolService,
    ) {}

    /**
     * Creates a Koombiyo order for a given orderId.
     * Called synchronously from readyToShip.
     * Returns the assigned waybillNumber.
     * Retries up to 3 times if waybill is already used externally.
     */
    async createKoombiyoOrder(
        orderId: string,
        vehicleType: KoombiyoVehicleType,
        retryCount = 0,
    ): Promise<string> {
        const MAX_RETRIES = 3;
        if (retryCount > MAX_RETRIES) {
            throw new InternalServerErrorException(
                `Failed after ${MAX_RETRIES} retries: All dequeued waybills were already used. Please contact support.`,
            );
        }
        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: {
                purchase: {
                    include: {
                        deliveryAddress: {
                            include: {
                                district: true,
                                city: true,
                            },
                        },
                        pickupPoint: {
                            include: {
                                district: true,
                                city: true,
                            },
                        },
                    },
                },
                items: {
                    where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
                },
            },
        });

        if (!order) throw new NotFoundException('Order not found');
        if ((order as any).koombiyoOrder) {
            throw new BadRequestException('Koombiyo order already exists for this order');
        }

        const purchase = (order as any).purchase as any;
        if (!purchase) throw new BadRequestException('Purchase not found for order');

        const { receiverName, receiverStreet, receiverDistrict, receiverCity, receiverPhone } =
            this.resolveDeliveryTarget(purchase, order as any);

        if (!receiverDistrict || !receiverCity) {
            throw new BadRequestException(
                'Delivery address district/city is not mapped to Koombiyo. Please run the location sync.',
            );
        }

        // Load L3 category names for description
        // Use categoryLevel3Id if available (newer orders), fallback to productName (legacy)
        const categoryIds = (order as any).items
            .map((i: any) => i.categoryLevel3Id)
            .filter((id: string | null) => id);

        let categoryMap = new Map<string, string>();
        if (categoryIds.length > 0) {
            const categories = await this.prisma.category.findMany({
                where: { id: { in: categoryIds } },
                select: { id: true, name: true },
            });
            categoryMap = new Map(categories.map((c: any) => [c.id, c.name]));
        }

        // Description: product third-level category name x quantity (or productName as fallback)
        const description = (order as any).items
            .map((i: any) => {
                const categoryName = i.categoryLevel3Id ? categoryMap.get(i.categoryLevel3Id) : undefined;
                const displayName = categoryName || i.productName || 'Product';
                return `${displayName} x${i.quantity}`;
            })
            .join(', ')
            .slice(0, 250);

        const getCod =
            purchase.paymentMethod === PaymentMethod.CASH_ON_DELIVERY
                ? Number((order as any).total)
                : 0;

        // Step A: Dequeue one waybill atomically (short DB transaction — no HTTP inside)
        let waybillNumber: string | null = null;
        await this.prisma.$transaction(async (tx) => {
            waybillNumber = await this.waybillPool.dequeue(tx, orderId);
            if (!waybillNumber) {
                throw new BadRequestException(
                    'No waybill barcodes available. Please wait for the pool to refill or contact support.',
                );
            }
        });

        // Step B: Call Koombiyo API (outside transaction — avoids holding DB connection during network I/O)
        try {
            const koombiyoResponse = await this.koombiyo.addOrder({
                orderWaybillid: waybillNumber!,
                orderNo: order.orderId,
                receiverName,
                receiverStreet,
                receiverDistrict,
                receiverCity,
                receiverPhone,
                description,
                getCod,
            });
            this.logger.log(`Koombiyo order created: waybill=${waybillNumber}, orderId=${orderId}`);
            this.logger.debug(`Koombiyo response: ${JSON.stringify(koombiyoResponse)}`);
        } catch (err: any) {
            const errorMsg = (err.message || err.response?.data?.message || '').toLowerCase();
            const isAlreadyUsed = errorMsg.includes('already used') ||
                                 errorMsg.includes('duplicate') ||
                                 errorMsg.includes('waybill already');

            if (isAlreadyUsed) {
                // Waybill was consumed externally (e.g., manually in Koombiyo dashboard)
                // Release it and retry with a fresh one
                this.logger.warn(`Waybill ${waybillNumber} already used externally (retry ${retryCount + 1}/${MAX_RETRIES}). Releasing and trying next waybill...`);
                await this.waybillPool.release(waybillNumber!);

                // Recursively retry with a fresh waybill
                return this.createKoombiyoOrder(orderId, vehicleType, retryCount + 1);
            }

            // Other errors: release and fail
            await this.waybillPool.release(waybillNumber!);
            this.logger.error(`Koombiyo Add Order failed for ${orderId}: ${err.message}`);
            throw new InternalServerErrorException(
                'Failed to register shipment with Koombiyo. Please try again.',
            );
        }

        // Step C: Record the Koombiyo order link in DB
        await this.prisma.koombiyoOrder.create({
            data: {
                orderId,
                waybillNumber: waybillNumber!,
                vehicleType,
                pickupRequestId: null,
            },
        });

        return waybillNumber!;
    }

    /**
     * Cancels a Koombiyo order (before pickup) and releases the waybill back to pool.
     */
    async cancelKoombiyoOrder(orderId: string): Promise<void> {
        const koombiyoOrder = await this.prisma.koombiyoOrder.findUnique({
            where: { orderId },
        });
        if (!koombiyoOrder) return;

        if (koombiyoOrder.pickupRequestId) {
            this.logger.warn(
                `Cannot cancel Koombiyo order ${koombiyoOrder.waybillNumber} — already assigned to a pickup request`,
            );
            return;
        }

        try {
            await this.koombiyo.deleteOrder(koombiyoOrder.waybillNumber);
            this.logger.log(`Koombiyo order deleted: ${koombiyoOrder.waybillNumber}`);
        } catch (err: any) {
            this.logger.error(`Failed to delete Koombiyo order ${koombiyoOrder.waybillNumber}: ${err.message}`);
        }

        await this.prisma.$transaction(async (tx) => {
            await (tx as any).koombiyoOrder.delete({ where: { orderId } });
            await (tx as any).koombiyoWaybill.update({
                where: { waybillNumber: koombiyoOrder.waybillNumber },
                data: { isUsed: false, usedAt: null, orderId: null },
            });
        });
    }

    async getPodUrl(orderId: string, format: 'POD' | 'A6' | 'THERMAL' | 'DOT' = 'A6'): Promise<any> {
        const koombiyoOrder = await this.prisma.koombiyoOrder.findUnique({ where: { orderId } });
        if (!koombiyoOrder) throw new NotFoundException('No Koombiyo order found for this order');
        return this.koombiyo.getPod(koombiyoOrder.waybillNumber, format);
    }

    private resolveDeliveryTarget(purchase: any, order: any): {
        receiverName: string;
        receiverStreet: string;
        receiverDistrict: number;
        receiverCity: number;
        receiverPhone: string;
    } {
        if (purchase.deliveryMode === DeliveryMode.HOME_DELIVERY && purchase.deliveryAddress) {
            const addr = purchase.deliveryAddress;
            // Concatenate both phone numbers with comma separator
            const phones = [purchase.contactNumber, addr.contactNumber].filter(Boolean);
            const receiverPhone = phones.join(', ');

            const receiverDistrict = addr.district?.koombiyoId ?? 0;
            const receiverCity = addr.city?.koombiyoId ?? 0;

            this.logger.debug(
                `Delivery address: district=${addr.district?.name} (koombiyoId=${receiverDistrict}), city=${addr.city?.name} (koombiyoId=${receiverCity})`,
            );

            if (!receiverDistrict || !receiverCity) {
                this.logger.warn(
                    `Address missing Koombiyo IDs: district(${addr.district?.name})=${receiverDistrict}, city(${addr.city?.name})=${receiverCity}. Run location sync seed.`,
                );
            }

            return {
                receiverName: addr.contactName ?? '',
                receiverStreet: [addr.addressLine1, addr.addressLine2, addr.city?.name, addr.district?.name].filter(Boolean).join(', '),
                receiverDistrict,
                receiverCity,
                receiverPhone,
            };
        }

        // PICKUP_POINT — ship to the pickup branch
        if (purchase.deliveryMode === DeliveryMode.PICKUP_POINT && purchase.pickupPoint) {
            const pp = purchase.pickupPoint;
            // Concatenate both phone numbers with comma separator
            const ppPhone = pp.phoneNumbers?.[0] ?? '';
            const phones = [purchase.contactNumber, ppPhone].filter(Boolean);
            const receiverPhone = phones.join(', ');

            return {
                receiverName: pp.name,
                receiverStreet: pp.address,
                receiverDistrict: pp.district?.koombiyoId ?? 0,
                receiverCity: pp.city?.koombiyoId ?? 0,
                receiverPhone,
            };
        }

        throw new BadRequestException('Cannot resolve delivery target — no address or pickup point on purchase');
    }
}
