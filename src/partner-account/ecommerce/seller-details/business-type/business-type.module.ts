import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { EcommerceAuthModule } from '../../../../partners-auth/ecommerce/ecommerce-auth.module';
import { BusinessTypeController } from './controllers/business-type.controller';
import { BusinessTypeService } from './services/business-type.service';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
        EcommerceAuthModule,
    ],
    controllers: [BusinessTypeController],
    providers: [BusinessTypeService],
    exports: [BusinessTypeService],
})
export class BusinessTypeModule {}
