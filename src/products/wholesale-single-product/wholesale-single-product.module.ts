import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WholesaleSingleProductController } from './wholesale-single-product.controller';
import { WholesaleSingleProductService } from './services/wholesale-single-product.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { MediaCenterModule } from '../../media-center/media-center.module';
import { ProductIdGeneratorService } from '../single-product/services/product-id-generator.service';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

/**
 * Wholesale Single Product Module
 * Reuses ProductIdGeneratorService from SingleProductModule.
 */
@Module({
    imports: [PrismaModule, MediaCenterModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [WholesaleSingleProductController],
    providers: [WholesaleSingleProductService, ProductIdGeneratorService],
    exports: [WholesaleSingleProductService],
})
export class WholesaleSingleProductModule {}
