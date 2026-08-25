import { Controller, Post, Body, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { CommissionCalculatorService } from './commission-calculator.service';
import { CommissionCalculatorDto } from './dto/commission-calculator.dto';

/**
 * POST /partners/ecommerce/payments/commission-calculator
 *
 * Calculates the seller's net earnings for a given price, category, and payment method.
 * Commission rate is looked up from the L3 category. Card payment fee is read from
 * the CARD_PAYMENT_FEE_RATE env variable and applied only when paymentMethod = CARD.
 */
@UseGuards(SellerJwtAuthGuard)
@Controller('partners/ecommerce/payments/commission-calculator')
export class CommissionCalculatorController {
    constructor(private readonly svc: CommissionCalculatorService) {}

    @Post()
    @HttpCode(HttpStatus.OK)
    calculate(@Body() dto: CommissionCalculatorDto) {
        return this.svc.calculate(dto);
    }
}
