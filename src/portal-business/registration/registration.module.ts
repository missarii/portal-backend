import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessSharedModule } from '../shared/shared.module';
import { BusinessRegistrationController } from './controllers/business-registration.controller';
import { BusinessRegistrationService } from './services/business-registration.service';

@Module({
  imports: [PrismaModule, AuthModule, BusinessSharedModule],
  controllers: [BusinessRegistrationController],
  providers: [BusinessRegistrationService],
  exports: [BusinessRegistrationService],
})
export class BusinessRegistrationModule {}
