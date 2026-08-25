import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ProductStockModule } from '../products/stock/product-stock.module';
import { CartModule } from '../cart/cart.module';
import { UserProfileModule } from '../user-personal-info/user-personal-info.module';
import { SellerEmailModule } from '../seller-orders/seller-email.module';
import { OrdersService } from './services/orders.service';
import { OrderIdGeneratorService } from './services/order-id-generator.service';
import { OrdersController } from './controllers/orders.controller';
import { OrderExpiryCron } from './cron/order-expiry.cron';
import { OrderEmailsService } from './buyer/order-emails.service';
import { OrderNotificationProcessor } from './notifications/processors/order-notification.processor';
import {
  ORDER_NOTIFICATION_QUEUE,
  OrderNotificationQueueService,
} from './notifications/services/order-notification-queue.service';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ProductStockModule,
    CartModule,
    UserProfileModule,
    SellerEmailModule,
    BullModule.registerQueue({ name: ORDER_NOTIFICATION_QUEUE }),
  ],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderIdGeneratorService,
    OrderExpiryCron,
    OrderEmailsService,
    OrderNotificationQueueService,
    OrderNotificationProcessor,
  ],
  exports: [OrdersService, OrderIdGeneratorService, OrderEmailsService],
})
export class OrdersModule {}
