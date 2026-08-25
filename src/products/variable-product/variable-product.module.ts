import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { VariableProductController } from './variable-product.controller';
import { VariableProductService } from './services/variable-product.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { MediaCenterModule } from '../../media-center/media-center.module';
import { SingleProductModule } from '../single-product/single-product.module';
import { CART_VALIDATION_QUEUE } from '../../cart/processors/cart-validation.processor';

@Module({
    imports: [
        PrismaModule,
        MediaCenterModule,
        SingleProductModule, // For ProductIdGeneratorService
        BullModule.registerQueue({ name: CART_VALIDATION_QUEUE }),
    ],
    controllers: [VariableProductController],
    providers: [VariableProductService],
    exports: [VariableProductService],
})
export class VariableProductModule {}
