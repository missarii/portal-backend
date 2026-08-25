import { Module } from '@nestjs/common';
import { CategoryService } from './services/category.service';
import { CategoryController } from './controllers/category.controller';
import { BankService } from './services/bank.service';
import { BankController, BranchController } from './controllers/bank.controller';
import { LocationService } from './services/location.service';
import { LocationController } from './controllers/location.controller';
import { BrandService } from './services/brand.service';
import { BrandController } from './controllers/brand.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
    imports: [PrismaModule],
    controllers: [
        CategoryController,
        BankController,
        BranchController,
        LocationController,
        BrandController,
    ],
    providers: [CategoryService, BankService, LocationService, BrandService],
    exports: [CategoryService, BankService, LocationService, BrandService],
})
export class MasterDataModule { }