import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerDropoffPointsService } from '../services/seller-dropoff-points.service';

@Controller('partners/ecommerce/dropoff-points')
@UseGuards(SellerJwtAuthGuard)
export class SellerDropoffPointsController {
    constructor(private readonly sellerDropoffPointsService: SellerDropoffPointsService) {}

    /** GET /partners/ecommerce/dropoff-points */
    @Get()
    getDropoffPoints(@Request() req: any) {
        return this.sellerDropoffPointsService.getDropoffPoints(req.user.id);
    }
}
