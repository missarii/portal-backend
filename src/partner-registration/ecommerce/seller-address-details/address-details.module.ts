import { Module } from '@nestjs/common';
import { AddressDetailsController } from './controllers/address-details.controller';
import { AddressDetailsService } from './services/address-details.service';
import { PrismaModule } from '../../../prisma/prisma.module';
import { CommonModule } from '../../../common/common.module';
import { SellerManagementModule } from '../../../admin/seller-management/seller-management.module';

@Module({
    imports: [PrismaModule, CommonModule, SellerManagementModule],
    controllers: [AddressDetailsController],
    providers: [AddressDetailsService],
    exports: [AddressDetailsService],
})
export class AddressDetailsModule { }
