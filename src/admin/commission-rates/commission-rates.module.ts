import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminCommissionRatesController } from './commission-rates.controller';
import { AdminCommissionRatesService } from './commission-rates.service';

@Module({
    imports: [PrismaModule],
    controllers: [AdminCommissionRatesController],
    providers: [AdminCommissionRatesService],
})
export class AdminCommissionRatesModule {}
