import { Controller, Delete, Param } from '@nestjs/common';
import { CleanupService } from '../services/cleanup.service';

@Controller('internal/cleanup')
export class CleanupController {
    constructor(private readonly cleanupService: CleanupService) {}

    @Delete('buyer/:userId/orders')
    cleanupBuyerOrders(@Param('userId') userId: string) {
        return this.cleanupService.cleanupBuyerOrders(userId);
    }

    @Delete('seller/:sellerId/orders')
    cleanupSellerOrders(@Param('sellerId') sellerId: string) {
        return this.cleanupService.cleanupSellerOrders(sellerId);
    }

    @Delete('seller/:sellerId/products')
    cleanupSellerProducts(@Param('sellerId') sellerId: string) {
        return this.cleanupService.cleanupSellerProducts(sellerId);
    }
}
