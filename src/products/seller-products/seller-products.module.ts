import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SellerProductsController } from './seller-products.controller';
import { SellerProductsService } from './services/seller-products.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { ProductStockModule } from '../stock/product-stock.module';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

/**
 * Seller Products Module
 *
 * Handles cross-type seller operations:
 *   - Unified product list (all 4 types in one endpoint)
 *   - Product detail (type-aware)
 *   - Delete / Restore
 *   - Toggle availability (Active ↔ Inactive)
 *   - Resubmit for review
 *   - Duplicate as draft
 *   - Version history
 *   - Quick price update (no admin approval)
 *   - Quick stock update (no admin approval)
 */
@Module({
    imports: [PrismaModule, ProductStockModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [SellerProductsController],
    providers: [SellerProductsService],
    exports: [SellerProductsService],
})
export class SellerProductsModule {}
