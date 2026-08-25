import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { RejectionReasonsService } from './rejection-reasons.service';
import { RejectionReasonsController } from './rejection-reasons.controller';

@Module({
    imports: [PrismaModule],
    controllers: [RejectionReasonsController],
    providers: [RejectionReasonsService],
    exports: [RejectionReasonsService],
})
export class RejectionReasonsModule { }
