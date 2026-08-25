import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminAuthModule } from '../auth/admin-auth.module';
import { TestUtilsController } from './test-utils.controller';
import { TestUtilsService } from './test-utils.service';

@Module({
    imports: [PrismaModule, AdminAuthModule],
    controllers: [TestUtilsController],
    providers: [TestUtilsService],
})
export class TestUtilsModule {}
