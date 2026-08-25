import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { S3Service } from '../../../../common/services/s3.service';
import { BusinessDetailsController } from './controllers/business-details.controller';
import { BusinessDetailsService } from './services/business-details.service';

/**
 * Business Details Module
 * Provides a unified endpoint to get all business-related information
 * Returns only relevant data based on business type (LOCAL_SELLER or COMPANY)
 */
@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
    ],
    controllers: [BusinessDetailsController],
    providers: [BusinessDetailsService, S3Service],
    exports: [BusinessDetailsService],
})
export class BusinessDetailsModule {}
