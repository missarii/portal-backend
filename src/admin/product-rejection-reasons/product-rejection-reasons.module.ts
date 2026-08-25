import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ProductRejectionReasonsService } from './product-rejection-reasons.service';
import { ProductRejectionReasonsController } from './product-rejection-reasons.controller';

@Module({
    imports: [PrismaModule],
    controllers: [ProductRejectionReasonsController],
    providers: [ProductRejectionReasonsService],
    exports: [ProductRejectionReasonsService],
})
export class ProductRejectionReasonsModule { }
