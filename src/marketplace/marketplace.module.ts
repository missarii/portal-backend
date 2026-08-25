import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MarketplaceController } from './marketplace.controller';
import { HomeController } from './controllers/home.controller';
import { OffersController } from './controllers/offers.controller';
import { SearchController } from './controllers/search.controller';
import { MarketplaceService } from './services/marketplace.service';
import { HomeService } from './services/home.service';
import { OffersService } from './services/offers.service';
import { SearchService } from './services/search.service';
import { ViewTrackingService } from './services/view-tracking.service';
import { StoreViewTrackingService } from './services/store-view-tracking.service';
import { OfferCleanupService } from './services/offer-cleanup.service';
import { DeliveryCalcService } from './services/delivery-calc.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { WishlistModule } from '../wishlist/wishlist.module';
import { CART_VALIDATION_QUEUE } from '../cart/processors/cart-validation.processor';

@Module({
    imports: [PrismaModule, AuthModule, WishlistModule, BullModule.registerQueue({ name: CART_VALIDATION_QUEUE })],
    controllers: [MarketplaceController, HomeController, OffersController, SearchController],
    providers: [MarketplaceService, HomeService, OffersService, SearchService, ViewTrackingService, StoreViewTrackingService, OfferCleanupService, DeliveryCalcService],
    exports: [MarketplaceService, HomeService, OffersService, SearchService, ViewTrackingService, StoreViewTrackingService, OfferCleanupService],
})
export class MarketplaceModule {}
