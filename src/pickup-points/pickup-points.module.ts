import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PickupPointsController } from './controllers/pickup-points.controller';
import { PickupPointsService } from './services/pickup-points.service';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [PickupPointsController],
    providers: [PickupPointsService],
})
export class PickupPointsModule {}
