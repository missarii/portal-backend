import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EcommerceAuthModule } from '../partners-auth/ecommerce/ecommerce-auth.module';
import { OrdersModule } from '../orders/orders.module';
import { KoombiyoModule } from '../logistics/koombiyo/koombiyo.module';
import { SellerEmailModule } from './seller-email.module';
import { SellerOrdersService } from './services/seller-orders.service';
import { SellerOrdersController } from './controllers/seller-orders.controller';
import { SellerDropoffPointsService } from './services/seller-dropoff-points.service';
import { SellerDropoffPointsController } from './controllers/seller-dropoff-points.controller';

@Module({
    imports: [PrismaModule, EcommerceAuthModule, OrdersModule, KoombiyoModule, SellerEmailModule],
    controllers: [SellerOrdersController, SellerDropoffPointsController],
    providers: [SellerOrdersService, SellerDropoffPointsService],
    exports: [SellerOrdersService],
})
export class SellerOrdersModule {}
