import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../../../prisma/prisma.module';
import { EcommerceAuthModule } from '../../../partners-auth/ecommerce/ecommerce-auth.module';
import { SellerCommissionRatesController } from './commission-rates/commission-rates.controller';
import { SellerCommissionRatesService } from './commission-rates/commission-rates.service';
import { CommissionCalculatorController } from './commission-calculator/commission-calculator.controller';
import { CommissionCalculatorService } from './commission-calculator/commission-calculator.service';
import { SellerPayoutsController } from './payouts/seller-payouts.controller';
import { SellerPayoutsService } from './payouts/seller-payouts.service';
import { SellerPaymentSummaryController } from './payment-summary/seller-payment-summary.controller';
import { SellerPaymentSummaryService } from './payment-summary/seller-payment-summary.service';

@Module({
    imports: [PrismaModule, EcommerceAuthModule, ConfigModule],
    controllers: [
        SellerCommissionRatesController,
        CommissionCalculatorController,
        SellerPayoutsController,
        SellerPaymentSummaryController,
    ],
    providers: [
        SellerCommissionRatesService,
        CommissionCalculatorService,
        SellerPayoutsService,
        SellerPaymentSummaryService,
    ],
})
export class SellerPaymentsModule {}
