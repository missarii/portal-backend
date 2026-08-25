import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { KoombiyoReturnService } from './koombiyo-return.service';

@Injectable()
export class KoombiyoReturnCron {
    private readonly logger = new Logger(KoombiyoReturnCron.name);

    constructor(private readonly returnService: KoombiyoReturnService) {}

    @Cron('0 2 * * *') // 2am daily
    async syncReturns(): Promise<void> {
        this.logger.log('Nightly Koombiyo return sync starting...');
        await this.returnService.syncReturns();
        this.logger.log('Nightly Koombiyo return sync complete');
    }
}
