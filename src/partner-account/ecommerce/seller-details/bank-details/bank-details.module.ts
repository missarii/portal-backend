import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../../../prisma/prisma.module';
import { CommonModule } from '../../../../common/common.module';
import { BankDetailsController } from './controllers/bank-details.controller';
import { BankDetailsService } from './services/bank-details.service';

@Module({
    imports: [
        PassportModule.register({ defaultStrategy: 'seller-jwt' }),
        PrismaModule,
        CommonModule,
    ],
    controllers: [BankDetailsController],
    providers: [BankDetailsService],
    exports: [BankDetailsService],
})
export class BankDetailsModule {}
