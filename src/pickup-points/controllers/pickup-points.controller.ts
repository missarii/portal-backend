import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PickupPointsService } from '../services/pickup-points.service';

@Controller('pickup-points')
@UseGuards(JwtAuthGuard)
export class PickupPointsController {
    constructor(private readonly pickupPointsService: PickupPointsService) {}

    /** GET /pickup-points */
    @Get()
    getPickupPoints(@Request() req: any) {
        return this.pickupPointsService.getPickupPoints(req.user.id);
    }
}
