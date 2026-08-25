import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UserProfileModule } from '../user-personal-info/user-personal-info.module';
import { AccountDeletionController } from './controllers/account-deletion.controller';
import { AccountDeletionService } from './services/account-deletion.service';
import { BuyerEligibilityService } from './services/buyer-eligibility.service';
import { BuyerAnonymizationService } from './services/buyer-anonymization.service';
import { DeletionAuditService } from './services/deletion-audit.service';
import { BuyerDeletionProcessor } from './jobs/buyer-deletion.processor';
import { WishlistModule } from '../wishlist/wishlist.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UserProfileModule,
    WishlistModule,
    BullModule.registerQueue({ name: 'buyer-account-deletion' }),
  ],
  controllers: [AccountDeletionController],
  providers: [
    AccountDeletionService,
    BuyerEligibilityService,
    BuyerAnonymizationService,
    DeletionAuditService,
    BuyerDeletionProcessor,
  ],
  exports: [AccountDeletionService, DeletionAuditService],
})
export class AccountDeletionModule {}
