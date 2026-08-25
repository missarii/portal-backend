import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { EcommerceAuthModule } from '../../../../partners-auth/ecommerce/ecommerce-auth.module';
import { SellerInfoController } from './controllers/seller-info.controller';
import { SellerInfoService } from './services/seller-info.service';
import { SellerWhatsappChangeService } from './services/seller-whatsapp-change.service';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
        EcommerceAuthModule,
    ],
    controllers: [SellerInfoController],
    providers: [SellerInfoService, SellerWhatsappChangeService],
    exports: [SellerInfoService, SellerWhatsappChangeService],
})
export class SellerInfoModule {}
