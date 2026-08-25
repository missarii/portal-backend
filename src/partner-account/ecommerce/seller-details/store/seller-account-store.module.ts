import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { CART_VALIDATION_QUEUE } from '../../../../cart/processors/cart-validation.processor';
import { SellerAccountStoreController } from './controllers/seller-account-store.controller';
import { SellerAccountStoreService } from './services/seller-account-store.service';
import { SellerHolidayModeSchedulerService } from './services/seller-holiday-mode-scheduler.service';
import { SellerPendingChangesAutoRevertService } from '../../services/seller-pending-changes-auto-revert.service';

/**
 * Seller Account Store Module
 * Handles store management in seller account section
 *
 * Features:
 * - Get complete store details
 * - Update store name (with admin approval & 180-day restriction)
 * - Update categories
 * - Upload/update store logo and banner
 * - Activate/deactivate holiday mode
 * - Automatic holiday mode activation via daily cron job (2 AM)
 * - Automatic revert of rejected changes via daily cron job (3 AM)
 */
@Module({
    imports: [
        PrismaModule,
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        CommonModule,
        BullModule.registerQueue({ name: CART_VALIDATION_QUEUE }),
    ],
    controllers: [SellerAccountStoreController],
    providers: [
        SellerAccountStoreService,
        SellerHolidayModeSchedulerService,
        SellerPendingChangesAutoRevertService,
    ],
    exports: [SellerAccountStoreService],
})
export class SellerAccountStoreModule { }
