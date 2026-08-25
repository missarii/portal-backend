import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerCommissionRatesService } from './commission-rates.service';
import { CommissionRatesQueryDto } from './dto/commission-rates-query.dto';

/**
 * GET /partners/ecommerce/payments/commission-rates
 * GET /partners/ecommerce/payments/commission-rates?search=phone
 *
 * Returns the full L1 → L2 → L3 category tree with commission rates.
 * L1 and L2 nodes carry a rateRange (min/max of their L3 descendants).
 * L3 nodes carry the exact rate.
 */
@UseGuards(SellerJwtAuthGuard)
@Controller('partners/ecommerce/payments/commission-rates')
export class SellerCommissionRatesController {
    constructor(private readonly svc: SellerCommissionRatesService) {}

    @Get()
    getCommissionRates(@Query() query: CommissionRatesQueryDto) {
        return this.svc.getCommissionRates(query.search);
    }
}
