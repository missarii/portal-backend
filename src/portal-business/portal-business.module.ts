import { Module } from '@nestjs/common';
import { BusinessProfileModule } from './business-profile/business-profile.module';
import { BusinessCategoriesModule } from './categories/categories.module';
import { ExploreModule } from './explore/explore.module';
import { BusinessInternalModule } from './internal/internal.module';
import { ManageBusinessModule } from './manage-business/manage-business.module';
import { BusinessMediaModule } from './media/media.module';
import { BusinessRegistrationModule } from './registration/registration.module';
import { BusinessSharedModule } from './shared/shared.module';

/**
 * Portal Business product root — import feature modules only.
 */
@Module({
  imports: [
    BusinessSharedModule,
    BusinessCategoriesModule,
    ExploreModule,
    BusinessProfileModule,
    BusinessMediaModule,
    BusinessRegistrationModule,
    ManageBusinessModule,
    BusinessInternalModule,
  ],
  exports: [
    BusinessSharedModule,
    BusinessCategoriesModule,
    ExploreModule,
    BusinessProfileModule,
    BusinessMediaModule,
    BusinessRegistrationModule,
    ManageBusinessModule,
  ],
})
export class PortalBusinessModule {}
