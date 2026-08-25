import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bullmq';
import { SentryGlobalFilter, SentryModule } from '@sentry/nestjs/setup';
import { LoggerModule } from 'nestjs-pino';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { SentryUserInterceptor } from './common/interceptors/sentry-user.interceptor';
import { pinoLoggerConfig } from './common/logging/pino.config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UserProfileModule } from './user-personal-info/user-personal-info.module';
import { UserAccountSecurityModule } from './user-account-security/user-account-security.module';
import { EcommerceAuthModule } from './partners-auth/ecommerce/ecommerce-auth.module';
import { MasterDataModule } from './master-data/master-data.module';
import { StoreDetailsModule } from './partner-registration/ecommerce/store-details/store-details.module';
import { BusinessDetailsModule } from './partner-registration/ecommerce/business-details/business-details.module';
import { BankDetailsModule } from './partner-registration/ecommerce/bank-details/bank-details.module';
import { AddressDetailsModule } from './partner-registration/ecommerce/seller-address-details/address-details.module';
import { SellerAccountStoreModule } from './partner-account/ecommerce/seller-details/store/seller-account-store.module';
import { SellerInfoModule } from './partner-account/ecommerce/seller-details/seller-info/seller-info.module';
import { CompanyInfoModule } from './partner-account/ecommerce/seller-details/company-info/company-info.module';
import { PersonInChargeModule } from './partner-account/ecommerce/seller-details/person-in-charge/person-in-charge.module';
import { BusinessTypeModule } from './partner-account/ecommerce/seller-details/business-type/business-type.module';
import { BankDetailsModule as SellerBankDetailsModule } from './partner-account/ecommerce/seller-details/bank-details/bank-details.module';
import { BusinessDetailsModule as CombinedBusinessDetailsModule } from './partner-account/ecommerce/seller-details/business-details/business-details.module';
import { AddressDetailsModule as SellerAddressDetailsModule } from './partner-account/ecommerce/seller-details/address-details/address-details.module';
import { CommonModule } from './common/common.module';
import { MediaCenterModule } from './media-center/media-center.module';
import { ProductsModule } from './products/products.module';
import { MarketplaceModule } from './marketplace/marketplace.module';
import { UserAddressesModule } from './user-addresses/user-addresses.module';
import { CartModule } from './cart/cart.module';
import { PickupPointsModule } from './pickup-points/pickup-points.module';
import { OrdersModule } from './orders/orders.module';
import { SellerOrdersModule } from './seller-orders/seller-orders.module';
import { InternalModule } from './internal/internal.module';
import { AccountDeletionModule } from './account-deletion/account-deletion.module';
import { SellerAccountDeletionModule } from './seller-account-deletion/seller-account-deletion.module';
import { SellerAccountSecurityModule } from './partner-account/ecommerce/account-security/account-security.module';
import { SellerHubHomeModule } from './seller-hub/home/seller-hub-home.module';
import { WishlistModule } from './wishlist/wishlist.module';
import { BuyerAccountModule } from './buyer-account/buyer-account.module';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';
import { PortalBusinessModule } from './portal-business/portal-business.module';
import { QaModule } from './qa/qa.module';

// Admin Modules
import { AdminAuthModule } from './admin/auth/admin-auth.module';
import { SellerManagementModule } from './admin/seller-management/seller-management.module';
import { MasterDataAdminModule } from './admin/master-data/master-data.module';
import { SellerAccountChangesModule } from './admin/seller-account-changes/seller-account-changes.module';
import { ProductRejectionReasonsModule } from './admin/product-rejection-reasons/product-rejection-reasons.module';
import { ProductManagementModule } from './admin/product-management/product-management.module';
import { TestUtilsModule } from './admin/test-utils/test-utils.module';
import { AdminCommissionRatesModule } from './admin/commission-rates/commission-rates.module';
import { SellerPaymentsModule } from './partner-account/ecommerce/payments/payments.module';
import { PayoutsModule } from './payouts/payouts.module';
import { ControlPanelAuthModule } from './control-panel/auth/control-panel-auth.module';
import { CpPayoutsModule } from './control-panel/payouts/cp-payouts.module';
import { KoombiyoModule } from './logistics/koombiyo/koombiyo.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    LoggerModule.forRoot(pinoLoggerConfig),
    ...(process.env.SENTRY_DSN ? [SentryModule.forRoot()] : []),
    ScheduleModule.forRoot(),
    BullModule.forRoot({
      connection: {
        url: process.env.REDIS_URL,
      },
    }),
    PrismaModule,
    HealthModule,
    MetricsModule,
    CommonModule,
    AuthModule,
    UserProfileModule,
    UserAccountSecurityModule,
    EcommerceAuthModule,
    MasterDataModule,
    StoreDetailsModule,
    BusinessDetailsModule,
    BankDetailsModule,
    AddressDetailsModule,
    SellerAccountStoreModule,
    SellerInfoModule,
    CompanyInfoModule,
    PersonInChargeModule,
    BusinessTypeModule,
    SellerBankDetailsModule,
    SellerAddressDetailsModule,
    CombinedBusinessDetailsModule,
    MediaCenterModule,
    ProductsModule,
    MarketplaceModule,
    UserAddressesModule,
    CartModule,
    PickupPointsModule,
    OrdersModule,
    SellerOrdersModule,
    InternalModule,
    AccountDeletionModule,
    SellerAccountDeletionModule,
    SellerAccountSecurityModule,
    SellerHubHomeModule,
    WishlistModule,
    BuyerAccountModule,
        PortalBusinessModule,
    QaModule,

    SellerPaymentsModule,
    PayoutsModule,

    // Logistics
    KoombiyoModule,

    // Control Panel
    ControlPanelAuthModule,
    CpPayoutsModule,

    // Admin Modules
    AdminAuthModule,
    SellerManagementModule,
    MasterDataAdminModule,
    SellerAccountChangesModule,
    ProductRejectionReasonsModule,
    ProductManagementModule,
    AdminCommissionRatesModule,
    TestUtilsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    ...(process.env.SENTRY_DSN
      ? [
          { provide: APP_FILTER, useClass: SentryGlobalFilter },
          { provide: APP_INTERCEPTOR, useClass: SentryUserInterceptor },
        ]
      : []),
  ],
})
export class AppModule { }