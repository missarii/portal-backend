import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../../../prisma/prisma.module';
import { PassportModule } from '@nestjs/passport';

// Controllers
import { StoreDetailsController } from './controllers/store-details.controller';

// Services
import { StoreDetailsService } from './services/store-details.service';
import { StoreIdGeneratorService } from './services/store-id-generator.service';

// Business Details Module (for triggering initialization)
import { BusinessDetailsModule } from '../business-details/business-details.module';
import { SellerManagementModule } from '../../../admin/seller-management/seller-management.module';

/**
 * Store Details Module
 * Handles store registration for ecommerce sellers (Step 1)
 * 
 * Features:
 * - Store initialization after authentication
 * - Store name and category submission
 * - Store status management (Active → Pending → Approved/Rejected)
 * - Registration status tracking
 * - Triggers Business Details activation when store becomes PENDING
 * 
 * Dependencies:
 * - PrismaModule for database access
 * - PassportModule for JWT authentication guards
 * - BusinessDetailsModule (forwardRef) for triggering step 2
 */
@Module({
    imports: [
        PrismaModule,
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        forwardRef(() => BusinessDetailsModule),
        SellerManagementModule,
    ],
    controllers: [StoreDetailsController],
    providers: [
        StoreDetailsService,
        StoreIdGeneratorService,
    ],
    exports: [
        StoreDetailsService,
        StoreIdGeneratorService,
    ],
})
export class StoreDetailsModule { }
