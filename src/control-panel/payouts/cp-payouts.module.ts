import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { PrismaModule } from '../../prisma/prisma.module';
import { CommonModule } from '../../common/common.module';
import { ControlPanelAuthModule } from '../auth/control-panel-auth.module';
import { CpPayoutsController } from './cp-payouts.controller';
import { CpPayoutsService } from './services/cp-payouts.service';

@Module({
    imports: [PrismaModule, CommonModule, ControlPanelAuthModule, MulterModule.register()],
    controllers: [CpPayoutsController],
    providers: [CpPayoutsService],
})
export class CpPayoutsModule {}
