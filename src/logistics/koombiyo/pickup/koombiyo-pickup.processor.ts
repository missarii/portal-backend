import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { KoombiyoVehicleType } from '@prisma/client';
import { KOOMBIYO_PICKUP_QUEUE, KoombiyoPickupService } from './koombiyo-pickup.service';

@Processor(KOOMBIYO_PICKUP_QUEUE)
export class KoombiyoPickupProcessor extends WorkerHost {
    private readonly logger = new Logger(KoombiyoPickupProcessor.name);

    constructor(private readonly pickupService: KoombiyoPickupService) {
        super();
    }

    async process(job: Job<{ sellerId: string; vehicleType: KoombiyoVehicleType }>): Promise<void> {
        const { sellerId, vehicleType } = job.data;
        this.logger.log(`Processing pickup job for seller ${sellerId}, vehicle=${vehicleType}`);
        await this.pickupService.executePickup(sellerId, vehicleType);
    }
}
