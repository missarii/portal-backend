import { Module, forwardRef } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../../prisma/prisma.module';
import { CommonModule } from '../../../common/common.module';
import { BusinessDetailsController } from './controllers/business-details.controller';
import { BusinessDetailsService } from './services/business-details.service';
import { SellerWhatsappVerificationService } from './services/seller-whatsapp-verification.service';
import { SmsService } from '../../../auth/services/sms.service';
import { StoreDetailsModule } from '../store-details/store-details.module';
import { BankDetailsModule } from '../bank-details/bank-details.module';
import { SellerManagementModule } from '../../../admin/seller-management/seller-management.module';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
        ConfigModule,
        forwardRef(() => StoreDetailsModule),
        forwardRef(() => BankDetailsModule),
        // Seller management used to recalculate registration status after submissions
        SellerManagementModule,
    ],
    controllers: [BusinessDetailsController],
    providers: [
        BusinessDetailsService,
        SellerWhatsappVerificationService,
        SmsService,
    ],
    exports: [BusinessDetailsService],
})
export class BusinessDetailsModule { }
