import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessMediaModule } from '../media/media.module';
import { ManageBusinessGalleryController } from './controllers/manage-business-gallery.controller';
import { ManageBusinessListController } from './controllers/manage-business-list.controller';
import { ManageBusinessLocationHoursController } from './controllers/manage-business-location-hours.controller';
import { ManageBusinessMenuController } from './controllers/manage-business-menu.controller';
import { ManageBusinessOfferingsController } from './controllers/manage-business-offerings.controller';
import { ManageBusinessOverviewController } from './controllers/manage-business-overview.controller';
import { ManageBusinessQuestionsController } from './controllers/manage-business-questions.controller';
import { ManageBusinessServiceAreaFacilitiesController } from './controllers/manage-business-service-area-facilities.controller';
import { ManageBusinessTrustRecognitionController } from './controllers/manage-business-trust-recognition.controller';
import { ManageBusinessGalleryService } from './services/manage-business-gallery.service';
import { ManageBusinessListService } from './services/manage-business-list.service';
import { ManageBusinessLocationHoursService } from './services/manage-business-location-hours.service';
import { ManageBusinessMenuService } from './services/manage-business-menu.service';
import { ManageBusinessOfferingsService } from './services/manage-business-offerings.service';
import { ManageBusinessOverviewService } from './services/manage-business-overview.service';
import { ManageBusinessQuestionsService } from './services/manage-business-questions.service';
import { ManageBusinessServiceAreaFacilitiesService } from './services/manage-business-service-area-facilities.service';
import { ManageBusinessTrustRecognitionService } from './services/manage-business-trust-recognition.service';

@Module({
  imports: [PrismaModule, AuthModule, BusinessMediaModule],
  controllers: [
    ManageBusinessListController,
    ManageBusinessOverviewController,
    ManageBusinessLocationHoursController,
    ManageBusinessServiceAreaFacilitiesController,
    ManageBusinessTrustRecognitionController,
    ManageBusinessGalleryController,
    ManageBusinessOfferingsController,
    ManageBusinessMenuController,
    ManageBusinessQuestionsController,
  ],
  providers: [
    ManageBusinessListService,
    ManageBusinessOverviewService,
    ManageBusinessLocationHoursService,
    ManageBusinessServiceAreaFacilitiesService,
    ManageBusinessTrustRecognitionService,
    ManageBusinessGalleryService,
    ManageBusinessOfferingsService,
    ManageBusinessMenuService,
    ManageBusinessQuestionsService,
  ],
  exports: [
    ManageBusinessListService,
    ManageBusinessOverviewService,
    ManageBusinessLocationHoursService,
    ManageBusinessServiceAreaFacilitiesService,
    ManageBusinessTrustRecognitionService,
    ManageBusinessGalleryService,
    ManageBusinessOfferingsService,
    ManageBusinessMenuService,
    ManageBusinessQuestionsService,
  ],
})
export class ManageBusinessModule {}
