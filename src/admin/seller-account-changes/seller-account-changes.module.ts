import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RejectionReasonsModule } from '../rejection-reasons/rejection-reasons.module';
import { SellerAccountChangesController } from './controllers/seller-account-changes.controller';
import { SellerAccountChangesService } from './services/seller-account-changes.service';
import { SellerAccountAutoRevertCron } from './cron/seller-account-auto-revert.cron';

@Module({
    imports: [PrismaModule, RejectionReasonsModule],
    controllers: [SellerAccountChangesController],
    providers: [SellerAccountChangesService, SellerAccountAutoRevertCron],
    exports: [SellerAccountChangesService],
})
export class SellerAccountChangesModule {}
