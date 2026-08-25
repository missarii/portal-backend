import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BuyerAccountService } from './buyer-account.service';

@Controller('account')
@UseGuards(JwtAuthGuard)
export class BuyerAccountController {
    constructor(private readonly buyerAccountService: BuyerAccountService) {}

    @Get('summary')
    getAccountSummary(@Request() req: any) {
        return this.buyerAccountService.getAccountSummary(req.user.id);
    }
}
