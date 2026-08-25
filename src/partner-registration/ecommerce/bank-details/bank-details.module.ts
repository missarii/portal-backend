import { Module, forwardRef } from '@nestjs/common';
import { BankDetailsController } from './controllers';
import { BankDetailsService } from './services';
import { PrismaModule } from '../../../prisma/prisma.module';
import { CommonModule } from '../../../common/common.module';
import { AddressDetailsModule } from '../seller-address-details/address-details.module';
import { SellerManagementModule } from '../../../admin/seller-management/seller-management.module';

@Module({
    imports: [PrismaModule, CommonModule, forwardRef(() => AddressDetailsModule), SellerManagementModule],
    controllers: [BankDetailsController],
    providers: [BankDetailsService],
    exports: [BankDetailsService],
})
export class BankDetailsModule { }
