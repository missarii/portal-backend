import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SellerOrderEmailsService } from './services/seller-order-emails.service';

@Module({
  imports: [PrismaModule],
  providers: [SellerOrderEmailsService],
  exports: [SellerOrderEmailsService],
})
export class SellerEmailModule {}
