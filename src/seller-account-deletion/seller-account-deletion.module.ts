import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../prisma/prisma.module';
import { EcommerceAuthModule } from '../partners-auth/ecommerce/ecommerce-auth.module';
import { AccountDeletionModule } from '../account-deletion/account-deletion.module';
import { SellerAccountDeletionController } from './controllers/seller-account-deletion.controller';
import { SellerAccountDeletionService } from './services/seller-account-deletion.service';
import { SellerEligibilityService } from './services/seller-eligibility.service';
import { SellerAnonymizationService } from './services/seller-anonymization.service';
import { SellerDeletionProcessor } from './jobs/seller-deletion.processor';

@Module({
  imports: [
    PrismaModule,
    EcommerceAuthModule,
    AccountDeletionModule,
    BullModule.registerQueue({ name: 'seller-account-deletion' }),
  ],
  controllers: [SellerAccountDeletionController],
  providers: [
    SellerAccountDeletionService,
    SellerEligibilityService,
    SellerAnonymizationService,
    SellerDeletionProcessor,
  ],
  exports: [SellerAccountDeletionService],
})
export class SellerAccountDeletionModule {}
