import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { EcommerceAuthModule } from '../../../../partners-auth/ecommerce/ecommerce-auth.module';
import { CompanyInfoController } from './controllers/company-info.controller';
import { CompanyInfoService } from './services/company-info.service';
import { CompanyWhatsappChangeService } from './services/company-whatsapp-change.service';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
        EcommerceAuthModule,
    ],
    controllers: [CompanyInfoController],
    providers: [CompanyInfoService, CompanyWhatsappChangeService],
    exports: [CompanyInfoService, CompanyWhatsappChangeService],
})
export class CompanyInfoModule {}
