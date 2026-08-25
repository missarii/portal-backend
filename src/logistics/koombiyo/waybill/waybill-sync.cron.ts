import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { WaybillPoolService } from './waybill-pool.service';

@Injectable()
export class WaybillSyncCron {
    private readonly logger = new Logger(WaybillSyncCron.name);

    constructor(private readonly pool: WaybillPoolService) {}

    @Cron(CronExpression.EVERY_DAY_AT_6AM)
    async refillPool() {
        this.logger.log('Daily waybill pool check running...');
        const added = await this.pool.refill();
        this.logger.log(`Waybill pool check complete. Added: ${added}`);
    }
}
