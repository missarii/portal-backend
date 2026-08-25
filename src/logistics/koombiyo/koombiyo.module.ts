import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import * as express from 'express';
import { PrismaModule } from '../../prisma/prisma.module';
import { PayoutsModule } from '../../payouts/payouts.module';
import { SellerEmailModule } from '../../seller-orders/seller-email.module';
import { OrdersModule } from '../../orders/orders.module';
import { KoombiyoHttpService } from './http/koombiyo-http.service';
import { WaybillPoolService } from './waybill/waybill-pool.service';
import { WaybillSyncCron } from './waybill/waybill-sync.cron';
import { KoombiyoOrderService } from './orders/koombiyo-order.service';
import { KOOMBIYO_PICKUP_QUEUE, KoombiyoPickupService } from './pickup/koombiyo-pickup.service';
import { KoombiyoPickupCutoffService } from './pickup/koombiyo-pickup-cutoff.service';
import { KoombiyoPickupProcessor } from './pickup/koombiyo-pickup.processor';
import { KoombiyoWebhookController } from './webhook/koombiyo-webhook.controller';
import { KoombiyoWebhookService } from './webhook/koombiyo-webhook.service';
import { KoombiyoReturnService } from './returns/koombiyo-return.service';
import { KoombiyoReturnCron } from './returns/koombiyo-return.cron';
import { KoombiyoLocationSyncService } from './sync/koombiyo-location-sync.service';

@Module({
    imports: [
        PrismaModule,
        PayoutsModule,
        SellerEmailModule,
        OrdersModule,
        BullModule.registerQueue({ name: KOOMBIYO_PICKUP_QUEUE }),
    ],
    controllers: [KoombiyoWebhookController],
    providers: [
        KoombiyoHttpService,
        WaybillPoolService,
        WaybillSyncCron,
        KoombiyoOrderService,
        KoombiyoPickupService,
        KoombiyoPickupCutoffService,
        KoombiyoPickupProcessor,
        KoombiyoWebhookService,
        KoombiyoReturnService,
        KoombiyoReturnCron,
        KoombiyoLocationSyncService,
    ],
    exports: [
        KoombiyoOrderService,
        KoombiyoPickupService,
        KoombiyoPickupCutoffService,
        WaybillPoolService,
        KoombiyoLocationSyncService,
    ],
})
export class KoombiyoModule implements NestModule {
    configure(consumer: MiddlewareConsumer) {
        consumer
            .apply(express.urlencoded({ extended: true }), express.json())
            .forRoutes({ path: 'webhook/koombiyo', method: RequestMethod.POST });
    }
}