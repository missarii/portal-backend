import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EcommerceAuthModule } from '../../partners-auth/ecommerce/ecommerce-auth.module';
import { SellerHubHomeController } from './controllers/seller-hub-home.controller';
import { SellerHubHomeService } from './services/seller-hub-home.service';

@Module({
    imports: [PrismaModule, EcommerceAuthModule],
    controllers: [SellerHubHomeController],
    providers: [SellerHubHomeService],
})
export class SellerHubHomeModule {}
