import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { BuyerAccountService } from './buyer-account.service';
import { BuyerAccountController } from './buyer-account.controller';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [BuyerAccountController],
    providers: [BuyerAccountService],
})
export class BuyerAccountModule {}
