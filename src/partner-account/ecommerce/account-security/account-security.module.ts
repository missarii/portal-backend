import { Module } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { EcommerceAuthModule } from '../../../partners-auth/ecommerce/ecommerce-auth.module';
import { AccountSecurityController } from './controllers/account-security.controller';
import { SellerAccountSettingsService } from './services/seller-account-settings.service';
import { SellerChangePasswordService } from './services/seller-change-password.service';
import { SellerChangeMobileService } from './services/seller-change-mobile.service';
import { SellerChangeEmailService } from './services/seller-change-email.service';

@Module({
    imports: [PrismaModule, EcommerceAuthModule],
    controllers: [AccountSecurityController],
    providers: [
        SellerAccountSettingsService,
        SellerChangePasswordService,
        SellerChangeMobileService,
        SellerChangeEmailService,
    ],
})
export class SellerAccountSecurityModule {}
