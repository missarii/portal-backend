import { Controller, Get, Param, Query, UseGuards, Request } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerPayoutsService } from './seller-payouts.service';
import { SellerPayoutsQueryDto } from './dto/seller-payouts-query.dto';

/**
 * GET /partners/ecommerce/payments/payouts         List + summary (3 visible statuses)
 * GET /partners/ecommerce/payments/payouts/:id     Full breakdown detail
 */
@UseGuards(SellerJwtAuthGuard)
@Controller('partners/ecommerce/payments/payouts')
export class SellerPayoutsController {
    constructor(private readonly svc: SellerPayoutsService) {}

    @Get()
    listPayouts(@Request() req: any, @Query() query: SellerPayoutsQueryDto) {
        return this.svc.listPayouts(req.user.id, query);
    }

    @Get(':payoutId')
    getPayoutDetail(@Request() req: any, @Param('payoutId') payoutId: string) {
        return this.svc.getPayoutDetail(req.user.id, payoutId);
    }
}
