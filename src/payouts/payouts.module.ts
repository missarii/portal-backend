import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { PayoutCalculatorService } from './services/payout-calculator.service';
import { PayoutInitiationService, PAYOUT_SCHEDULING_QUEUE } from './services/payout-initiation.service';
import { PayoutSchedulingProcessor } from './processors/payout-scheduling.processor';

@Module({
    imports: [
        PrismaModule,
        ConfigModule,
        BullModule.registerQueue({ name: PAYOUT_SCHEDULING_QUEUE }),
    ],
    providers: [PayoutCalculatorService, PayoutInitiationService, PayoutSchedulingProcessor],
    exports: [PayoutCalculatorService, PayoutInitiationService],
})
export class PayoutsModule {}
