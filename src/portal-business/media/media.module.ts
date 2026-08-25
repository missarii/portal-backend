import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { BusinessMediaController } from './controllers/business-media.controller';
import { BusinessMediaService } from './services/business-media.service';

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [BusinessMediaController],
  providers: [BusinessMediaService],
  exports: [BusinessMediaService],
})
export class BusinessMediaModule {}
