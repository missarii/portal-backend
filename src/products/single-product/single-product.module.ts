import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SingleProductController } from './single-product.controller';
import { SingleProductService } from './services/single-product.service';
import { ProductIdGeneratorService } from './services/product-id-generator.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { MediaCenterModule } from '../../media-center/media-center.module';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

/**
 * Single Product Module
 * Manages single product type operations
 */
@Module({
    imports: [PrismaModule, MediaCenterModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [SingleProductController],
    providers: [SingleProductService, ProductIdGeneratorService],
    exports: [SingleProductService, ProductIdGeneratorService],
})
export class SingleProductModule {}