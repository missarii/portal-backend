import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { CommonModule } from '../common/common.module';
import { MediaCenterService, MediaS3Service } from './services';
import { MediaFoldersController, MediaFilesController } from './controllers';

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    CommonModule
  ],
  controllers: [
    MediaFoldersController,
    MediaFilesController
  ],
  providers: [
    MediaCenterService,
    MediaS3Service
  ],
  exports: [
    MediaCenterService,
    MediaS3Service
  ]
})
export class MediaCenterModule {}