import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { BrandController } from './controllers/brand.controller';
import { BrandService } from './services/brand.service';

@Module({
    imports: [PrismaModule],
    controllers: [BrandController],
    providers: [BrandService],
})
export class MasterDataAdminModule { }