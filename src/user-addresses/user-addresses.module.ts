import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UserAddressesController } from './controllers/user-addresses.controller';
import { UserAddressesService } from './services/user-addresses.service';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [UserAddressesController],
  providers: [UserAddressesService],
  exports: [UserAddressesService],
})
export class UserAddressesModule {}
