import { Controller, Param, Post } from '@nestjs/common';
import { SimulateService } from '../services/simulate.service';

@Controller('internal/simulate')
export class SimulateController {
    constructor(private readonly simulateService: SimulateService) {}

    @Post('orders/:orderId/shipped')
    markOrderShipped(@Param('orderId') orderId: string) {
        return this.simulateService.markShipped(orderId);
    }

    @Post('orders/:orderId/in-transit')
    markInTransit(@Param('orderId') orderId: string) {
        return this.simulateService.markInTransit(orderId);
    }

    @Post('orders/:orderId/out-for-delivery')
    markOutForDelivery(@Param('orderId') orderId: string) {
        return this.simulateService.markOutForDelivery(orderId);
    }

    @Post('orders/:orderId/delivery-failed')
    markDeliveryFailed(@Param('orderId') orderId: string) {
        return this.simulateService.markDeliveryFailed(orderId);
    }

    @Post('orders/:orderId/ready-for-pickup')
    markReadyForPickup(@Param('orderId') orderId: string) {
        return this.simulateService.markReadyForPickup(orderId);
    }

    @Post('orders/:orderId/not-collected')
    markNotCollected(@Param('orderId') orderId: string) {
        return this.simulateService.markNotCollected(orderId);
    }

    @Post('orders/:orderId/delivered')
    markDelivered(@Param('orderId') orderId: string) {
        return this.simulateService.markDelivered(orderId);
    }
}
