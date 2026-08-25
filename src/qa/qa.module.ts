import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { EcommerceAuthModule } from '../partners-auth/ecommerce/ecommerce-auth.module';
import { ProductQaController } from './buyer/controllers/product-qa.controller';
import { ProductQaService } from './buyer/services/product-qa.service';
import { SellerQaController } from './seller/controllers/seller-qa.controller';
import { SellerQaService } from './seller/services/seller-qa.service';
import { SellerQaStatsService } from './seller/services/seller-qa-stats.service';

/**
 * Product Q&A + Ratings & Reviews module.
 *
 * Buyer-facing marketplace Product Q&A (ask + list) and the seller
 * "Ratings, Reviews & Questions" hub (dashboard, Q&A management, seller reviews,
 * product reviews).
 *
 * - AuthModule        → buyer JWT guards (OptionalJwtAuthGuard / JwtAuthGuard)
 * - EcommerceAuthModule → seller JWT strategy (SellerJwtAuthGuard)
 */
@Module({
  imports: [PrismaModule, AuthModule, EcommerceAuthModule],
  controllers: [ProductQaController, SellerQaController],
  providers: [ProductQaService, SellerQaService, SellerQaStatsService],
})
export class QaModule {}