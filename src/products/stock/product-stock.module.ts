import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ProductStockService } from './product-stock.service';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

@Module({
    imports: [BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    providers: [ProductStockService],
    exports: [ProductStockService],
})
export class ProductStockModule {}
