import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessGeoService } from './services/business-geo.service';
import { BusinessIdGeneratorService } from './services/business-id-generator.service';

@Module({
  imports: [PrismaModule],
  providers: [BusinessIdGeneratorService, BusinessGeoService],
  exports: [BusinessIdGeneratorService, BusinessGeoService],
})
export class BusinessSharedModule {}
