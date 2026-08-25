import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { NearbyBusinessesController } from './controllers/nearby-businesses.controller';
import { RecommendedBusinessesController } from './controllers/recommended-businesses.controller';
import { SavedBusinessesController } from './controllers/saved-businesses.controller';
import { SponsoredBusinessesController } from './controllers/sponsored-businesses.controller';
import { TrendingCategoriesController } from './controllers/trending-categories.controller';
import { ExploreApprovedListingsService } from './services/explore-approved-listings.service';
import { NearbyBusinessesService } from './services/nearby-businesses.service';
import { RecommendedBusinessesService } from './services/recommended-businesses.service';
import { SavedBusinessesService } from './services/saved-businesses.service';
import { SponsoredBusinessesService } from './services/sponsored-businesses.service';
import { TrendingCategoriesService } from './services/trending-categories.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [
    RecommendedBusinessesController,
    SponsoredBusinessesController,
    NearbyBusinessesController,
    SavedBusinessesController,
    TrendingCategoriesController,
  ],
  providers: [
    ExploreApprovedListingsService,
    RecommendedBusinessesService,
    SponsoredBusinessesService,
    NearbyBusinessesService,
    SavedBusinessesService,
    TrendingCategoriesService,
  ],
  exports: [
    ExploreApprovedListingsService,
    RecommendedBusinessesService,
    SponsoredBusinessesService,
    NearbyBusinessesService,
    SavedBusinessesService,
    TrendingCategoriesService,
  ],
})
export class ExploreModule {}
