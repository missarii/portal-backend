import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessCategoriesController } from './controllers/business-categories.controller';
import { BusinessCategoriesService } from './services/business-categories.service';

@Module({
  imports: [PrismaModule],
  controllers: [BusinessCategoriesController],
  providers: [BusinessCategoriesService],
  exports: [BusinessCategoriesService],
})
export class BusinessCategoriesModule {}
