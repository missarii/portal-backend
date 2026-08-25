import { Module, forwardRef } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../prisma/prisma.module';
import { StoreDetailsModule } from '../../partner-registration/ecommerce/store-details/store-details.module';
import { BusinessDetailsModule } from '../../partner-registration/ecommerce/business-details/business-details.module';
import { BankDetailsModule } from '../../partner-registration/ecommerce/bank-details/bank-details.module';
import { AddressDetailsModule } from '../../partner-registration/ecommerce/seller-address-details/address-details.module';

// Controllers
import { SellerAuthController } from './controllers/seller-auth.controller';

// Services
import { SellerAuthService } from './services/seller-auth.service';
import { SellerOtpService } from './services/seller-otp.service';
import { SellerEmailService } from './services/seller-email.service';
import { SellerVerificationService } from './services/seller-verification.service';
import { PartnerIdGeneratorService } from './services/partner-id-generator.service';
import { SellerSmsService } from './services/seller-sms.service';
import { SellerEmailSenderService } from './services/seller-email-sender.service';
import { SellerPasswordService } from './services/seller-password.service';

// Strategies
import { SellerJwtStrategy } from './strategies/seller-jwt.strategy';

/**
 * Ecommerce Partner Authentication Module
 * Handles all authentication for ecommerce sellers/partners
 * 
 * Features:
 * - Separate JWT strategy for sellers (seller-jwt)
 * - Separate SMS and Email services
 * - Separate password service with seller-specific policies
 * - Complete isolation from buyer authentication
 */
@Module({
    imports: [
        PrismaModule,
        BullModule.registerQueue({ name: 'seller-account-deletion' }),
        StoreDetailsModule,
        BusinessDetailsModule,
        BankDetailsModule,
        AddressDetailsModule,
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        JwtModule.register({
            secret: process.env.JWT_SECRET || 'your-secret-key',
            signOptions: {
                expiresIn: '7d',
            },
        }),
    ],
    controllers: [SellerAuthController],
    providers: [
        // Core auth services
        SellerAuthService,
        SellerOtpService,
        SellerEmailService,
        SellerVerificationService,
        PartnerIdGeneratorService,

        // Seller-specific infrastructure services
        SellerSmsService,
        SellerEmailSenderService,
        SellerPasswordService,

        // JWT Strategy
        SellerJwtStrategy,
    ],
    exports: [
        // Services
        SellerAuthService,
        SellerOtpService,
        SellerEmailService,
        SellerVerificationService,
        PartnerIdGeneratorService,
        SellerSmsService,
        SellerEmailSenderService,
        SellerPasswordService,

        // Strategy and Passport
        SellerJwtStrategy,
        PassportModule,
    ],
})
export class EcommerceAuthModule { }
