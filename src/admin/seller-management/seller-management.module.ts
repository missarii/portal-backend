import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { SellerManagementController } from './controllers/seller-management.controller';
import { SellerManagementService } from './services/seller-management.service';
import { AdminAuthModule } from '../auth/admin-auth.module';
import { RejectionReasonsModule } from '../rejection-reasons/rejection-reasons.module';
import { RejectionReasonsService } from '../rejection-reasons/rejection-reasons.service';
import { SellerEmailSenderService } from '../../partners-auth/ecommerce/services/seller-email-sender.service';
import { SellerSmsService } from '../../partners-auth/ecommerce/services/seller-sms.service';

/**
 * Seller Management Module
 * Admin module for reviewing and managing seller registrations
 */
@Module({
    imports: [PrismaModule, AdminAuthModule, RejectionReasonsModule],
    controllers: [SellerManagementController],
    providers: [SellerManagementService, RejectionReasonsService, SellerEmailSenderService, SellerSmsService],
    exports: [SellerManagementService],
})
export class SellerManagementModule { }
