import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { PicController } from './controllers/pic.controller';
import { PicService } from './services/pic.service';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
    ],
    controllers: [PicController],
    providers: [PicService],
    exports: [PicService],
})
export class PersonInChargeModule {}
