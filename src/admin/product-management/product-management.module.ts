import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { PrismaModule } from '../../prisma/prisma.module';
import { ProductManagementService } from './services/product-management.service';
import { ProductManagementController } from './product-management.controller';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

@Module({
    imports: [PrismaModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [ProductManagementController],
    providers: [ProductManagementService],
    exports: [ProductManagementService],
})
export class ProductManagementModule { }
