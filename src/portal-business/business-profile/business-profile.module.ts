import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { ExploreModule } from '../explore/explore.module';
import { BusinessSharedModule } from '../shared/shared.module';
import { BusinessProfileGalleryController } from './controllers/business-profile-gallery.controller';
import { BusinessProfileQuestionsController } from './controllers/business-profile-questions.controller';
import { BusinessProfileReportsController } from './controllers/business-profile-reports.controller';
import { BusinessProfileReviewsController } from './controllers/business-profile-reviews.controller';
import { BusinessProfileSimilarController } from './controllers/business-profile-similar.controller';
import { BusinessProfileController } from './controllers/business-profile.controller';
import { BusinessProfileGalleryService } from './services/business-profile-gallery.service';
import { BusinessProfileListingService } from './services/business-profile-listing.service';
import { BusinessProfileQuestionsService } from './services/business-profile-questions.service';
import { BusinessProfileReportsService } from './services/business-profile-reports.service';
import { BusinessProfileReviewsService } from './services/business-profile-reviews.service';
import { BusinessProfileSimilarService } from './services/business-profile-similar.service';
import { BusinessProfileService } from './services/business-profile.service';

@Module({
  imports: [PrismaModule, AuthModule, BusinessSharedModule, ExploreModule],
  controllers: [
    BusinessProfileGalleryController,
    BusinessProfileReviewsController,
    BusinessProfileQuestionsController,
    BusinessProfileSimilarController,
    BusinessProfileReportsController,
    BusinessProfileController,
  ],
  providers: [
    BusinessProfileListingService,
    BusinessProfileGalleryService,
    BusinessProfileReviewsService,
    BusinessProfileQuestionsService,
    BusinessProfileReportsService,
    BusinessProfileSimilarService,
    BusinessProfileService,
  ],
  exports: [
    BusinessProfileListingService,
    BusinessProfileService,
    BusinessProfileQuestionsService,
  ],
})
export class BusinessProfileModule {}
