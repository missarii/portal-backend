import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CartController } from './controllers/cart.controller';
import { CartService } from './services/cart.service';
import { CartValidationService } from './services/cart-validation.service';
import { CartValidationProcessor, CART_VALIDATION_QUEUE } from './processors/cart-validation.processor';
import { CartCleanupService } from './services/cart-cleanup.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { WishlistModule } from '../wishlist/wishlist.module';
import { MediaCenterModule } from '../media-center/media-center.module';

@Module({
    imports: [
        PrismaModule,
        AuthModule,
        WishlistModule,
        MediaCenterModule,
        BullModule.registerQueue({ name: CART_VALIDATION_QUEUE }),
    ],
    controllers: [CartController],
    providers: [CartService, CartValidationService, CartValidationProcessor, CartCleanupService],
    exports: [CartService, CartValidationService],
})
export class CartModule {}
