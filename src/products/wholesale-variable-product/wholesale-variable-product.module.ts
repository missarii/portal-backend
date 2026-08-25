import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WholesaleVariableProductController } from './wholesale-variable-product.controller';
import { WholesaleVariableProductService } from './services/wholesale-variable-product.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { MediaCenterModule } from '../../media-center/media-center.module';
import { ProductIdGeneratorService } from '../single-product/services/product-id-generator.service';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

/**
 * Wholesale Variable Product Module
 *
 * Reuses ProductIdGeneratorService from SingleProductModule.
 */
@Module({
    imports: [PrismaModule, MediaCenterModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [WholesaleVariableProductController],
    providers: [WholesaleVariableProductService, ProductIdGeneratorService],
    exports: [WholesaleVariableProductService],
})
export class WholesaleVariableProductModule {}
