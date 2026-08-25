import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { AddressDetailsController } from './controllers/address-details.controller';
import { AddressDetailsService } from './services/address-details.service';

/**
 * Address Details Module (Seller Account Section)
 * Manages seller address details updates with admin approval workflow
 *
 * Features:
 * - Get current address details (business, warehouse, return)
 * - Submit address updates for admin review
 * - 24-hour update restriction after admin approval
 * - Pending change tracking
 * - Rejection handling with 48-hour resubmission window
 */
@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
    ],
    controllers: [AddressDetailsController],
    providers: [AddressDetailsService],
    exports: [AddressDetailsService],
})
export class AddressDetailsModule {}
