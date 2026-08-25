import { Controller, Get, HttpCode, HttpStatus, UseGuards, Request } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerHubHomeService } from '../services/seller-hub-home.service';

@Controller('partners/ecommerce/home')
@UseGuards(SellerJwtAuthGuard)
export class SellerHubHomeController {
    constructor(private readonly sellerHubHomeService: SellerHubHomeService) {}

    /**
     * GET /partners/ecommerce/home
     * Returns store state, product carousel (up to 4), order summary and insights.
     * Requires completed registration (isRegistrationComplete = true).
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    getHome(@Request() req) {
        return this.sellerHubHomeService.getHomeData(req.user.id, req.user.isRegistrationComplete);
    }
}
