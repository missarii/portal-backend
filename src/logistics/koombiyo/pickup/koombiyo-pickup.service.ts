import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { KoombiyoVehicleType } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { KoombiyoHttpService } from '../http/koombiyo-http.service';
import { KoombiyoPickupCutoffService } from './koombiyo-pickup-cutoff.service';

export const KOOMBIYO_PICKUP_QUEUE = 'koombiyo-pickup';

@Injectable()
export class KoombiyoPickupService {
  private readonly logger = new Logger(KoombiyoPickupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly koombiyo: KoombiyoHttpService,
    private readonly config: ConfigService,
    private readonly cutoff: KoombiyoPickupCutoffService,
    @InjectQueue(KOOMBIYO_PICKUP_QUEUE) private readonly pickupQueue: Queue,
  ) {}

  /**
   * Enqueues a debounced pickup job for this seller.
   * If a job already exists for today it is replaced (re-debounced).
   * jobId: koombiyo-pickup-{sellerId}-{YYYY-MM-DD}
   *
   * If current Colombo time is past the seller's district cutoff,
   * the job is deferred to the next business day at 9:00 AM Colombo time.
   */
  async schedulePickup(
    sellerId: string,
    vehicleType: KoombiyoVehicleType,
  ): Promise<void> {
    const skipPickup =
      this.config.get<string>('KOOMBIYO_SEND_PICKUP_REQUEST', 'true') ===
      'false';
    if (skipPickup) {
      this.logger.log(
        `[TEST MODE] Pickup request skipped for seller ${sellerId}`,
      );
      return;
    }

    const districtId = await this.cutoff.getSellerKoombiyoDistrictId(sellerId);
    const isAllowed = this.cutoff.isPickupAllowedNow(districtId);

    const today = new Date().toISOString().slice(0, 10);
    const jobId = `koombiyo-pickup-${sellerId}-${today}`;

    const existing = await this.pickupQueue.getJob(jobId);
    if (existing) await existing.remove();

    let delay: number;
    let logMsg: string;

    if (isAllowed) {
      delay = Number(this.config.get('KOOMBIYO_PICKUP_DEBOUNCE_MS', '900000'));
      logMsg = `Pickup job scheduled for seller ${sellerId} in ${delay / 1000}s`;
    } else {
      delay = this.cutoff.getDelayToNextPickup(districtId);
      const next = this.cutoff.getNextBusinessDay9AM(new Date());
      const districtName = this.cutoff.getDistrictName(districtId);
      logMsg = `Pickup deferred for seller ${sellerId} (district=${districtName}). Rescheduled to ${next.toISOString()}`;
    }

    await this.pickupQueue.add(
      'create-pickup',
      { sellerId, vehicleType },
      {
        jobId,
        delay,
        attempts: 3,
        backoff: { type: 'exponential', delay: 60000 },
      },
    );
    this.logger.log(logMsg);
  }

  /**
   * Actually calls Koombiyo /Pickups. Invoked by the BullMQ processor.
   * Includes a defensive cutoff check in case the job fires past the cutoff window.
   */
  async executePickup(
    sellerId: string,
    vehicleType: KoombiyoVehicleType,
  ): Promise<void> {
    // Find all SHIPPED KoombiyoOrders with no pickupRequestId
    const pendingOrders = await this.prisma.koombiyoOrder.findMany({
      where: {
        pickupRequestId: null,
        order: { sellerId },
      },
      include: { order: true },
    });

    if (!pendingOrders.length) {
      this.logger.log(`No pending orders for pickup — seller ${sellerId}`);
      return;
    }

    // Load seller address for pickup coordinates and district validation
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      include: {
        addressDetails: {
          include: { businessDistrict: true, warehouseDistrict: true },
        },
      },
    });

    const addr = (seller as any)?.addressDetails;
    if (!addr) {
      this.logger.error(
        `Seller ${sellerId} has no address details — cannot create pickup request`,
      );
      throw new Error(
        'Cannot create pickup request: Seller has no address details. Please update your warehouse address.',
      );
    }

    const districtId = await this.cutoff.getSellerKoombiyoDistrictId(sellerId);

    if (districtId == null) {
      const districtName = addr.isWarehouseSameAsBusiness
        ? addr.warehouseDistrict?.name
        : addr.businessDistrict?.name;
      this.logger.error(
        `Seller ${sellerId} district "${districtName || 'Unknown'}" not mapped to Koombiyo`,
      );
      throw new Error(
        'Cannot create pickup request: Warehouse district is not mapped to Koombiyo. ' +
          'Please update your warehouse address with map location.',
      );
    }

    // Defensive cutoff check: if past cutoff, reschedule instead of calling Koombiyo
    if (!this.cutoff.isPickupAllowedNow(districtId)) {
      const next = this.cutoff.getNextBusinessDay9AM(new Date());
      const delay = this.cutoff.getDelayToNextPickup(districtId);
      const districtName = this.cutoff.getDistrictName(districtId);

      this.logger.warn(
        JSON.stringify({
          event: 'pickup_deferred',
          sellerId,
          districtId,
          districtName,
          nextPickup: next.toISOString(),
          delayMs: delay,
        }),
      );

      const today = new Date().toISOString().slice(0, 10);
      const jobId = `koombiyo-pickup-${sellerId}-${today}`;

      const existing = await this.pickupQueue.getJob(jobId);
      if (existing) await existing.remove();

      await this.pickupQueue.add(
        'create-pickup',
        { sellerId, vehicleType },
        {
          jobId,
          delay,
          attempts: 3,
          backoff: { type: 'exponential', delay: 60000 },
        },
      );

      this.logger.log(
        `Pickup rescheduled for seller ${sellerId} to ${next.toISOString()}`,
      );
      return;
    }

    const lat = Number(addr.warehouseLatitude ?? addr.businessLatitude ?? 0);
    const lng = Number(addr.warehouseLongitude ?? addr.businessLongitude ?? 0);
    const pickupAddress =
      addr.warehouseAddressLine1 ?? addr.businessAddressLine1 ?? '';
    const phone =
      addr.warehouseContactNumber ?? addr.businessContactNumber ?? '';

    if (!lat || !lng || lat === 0 || lng === 0) {
      this.logger.error(
        `Seller ${sellerId} warehouse/business has no valid GPS coordinates (lat=${lat}, lng=${lng}). ` +
          `Seller must set warehouse location with map pinpoint. Cannot create pickup request.`,
      );
      throw new Error(
        `Cannot create pickup request: Warehouse location coordinates not set. ` +
          `Please update warehouse address with map pinpoint in seller settings.`,
      );
    }

    const vehicleLabel =
      vehicleType === KoombiyoVehicleType.THREE_WHEEL
        ? 'Three wheel'
        : vehicleType.charAt(0) + vehicleType.slice(1).toLowerCase();

    let rawResponse: any;
    try {
      rawResponse = await this.koombiyo.addPickupRequest({
        vehicleType: vehicleLabel,
        pickup_address: pickupAddress,
        latitude: lat,
        longitude: lng,
        phone,
        qty: pendingOrders.length,
        pickup_remark: `Portal pickup — ${pendingOrders.length} parcel(s)`,
      });
      this.logger.log(
        `Pickup request created for seller ${sellerId}, qty=${pendingOrders.length}`,
      );
    } catch (err: any) {
      this.logger.error(
        `Pickup request failed for seller ${sellerId}: ${err.message}`,
      );
      throw err;
    }

    const pickupRequest = await this.prisma.koombiyoPickupRequest.create({
      data: {
        sellerId,
        vehicleType,
        pickupAddress,
        latitude: lat,
        longitude: lng,
        phone,
        qty: pendingOrders.length,
        remark: `Portal pickup — ${pendingOrders.length} parcel(s)`,
        rawResponse,
      },
    });

    await this.prisma.koombiyoOrder.updateMany({
      where: { id: { in: pendingOrders.map((o) => o.id) } },
      data: { pickupRequestId: pickupRequest.id },
    });
  }
}
