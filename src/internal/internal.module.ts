import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SimulateService } from './services/simulate.service';
import { SimulateController } from './controllers/simulate.controller';
import { CleanupService } from './services/cleanup.service';
import { CleanupController } from './controllers/cleanup.controller';
import { PayoutsModule } from '../payouts/payouts.module';

@Module({
    imports: [PrismaModule, PayoutsModule],
    controllers: [SimulateController, CleanupController],
    providers: [SimulateService, CleanupService],
})
export class InternalModule {}
