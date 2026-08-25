import { Controller, Get, Query, UseGuards, Request } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerPaymentSummaryService } from './seller-payment-summary.service';
import { PaymentSummaryQueryDto } from './dto/payment-summary-query.dto';

/**
 * GET /partners/ecommerce/payments/summary   Payment Summary screen
 *
 * Query:
 *   period  last7days | thisMonth | last30days | last90days (default) | lastYear | lifetime | custom
 *   from    YYYY-MM-DD  (required when period=custom)
 *   to      YYYY-MM-DD  (required when period=custom)
 *
 * hasData=false → show empty state.
 * hasData=true  → balance breakdown + nextPayoutDate + performance amounts (no trend data).
 */
@UseGuards(SellerJwtAuthGuard)
@Controller('partners/ecommerce/payments/summary')
export class SellerPaymentSummaryController {
    constructor(private readonly svc: SellerPaymentSummaryService) {}

    @Get()
    getSummary(@Request() req: any, @Query() query: PaymentSummaryQueryDto) {
        return this.svc.getSummary(req.user.id, query);
    }
}
