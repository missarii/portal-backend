import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessInternalController } from './controllers/business-internal.controller';
import { BusinessInternalService } from './services/business-internal.service';

@Module({
  imports: [PrismaModule],
  controllers: [BusinessInternalController],
  providers: [BusinessInternalService],
})
export class BusinessInternalModule {}
