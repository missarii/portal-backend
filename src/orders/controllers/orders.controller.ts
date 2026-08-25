import { Controller, Get, Param, Post, Patch, Delete, Body, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OrdersService } from '../services/orders.service';
import { PlaceOrderDto } from '../dto/place-order.dto';
import { ListOrdersDto } from '../dto/list-orders.dto';
import { CancelItemDto } from '../dto/cancel-item.dto';

@Controller('purchases')
@UseGuards(JwtAuthGuard)
export class OrdersController {
    constructor(private readonly ordersService: OrdersService) {}

    @Post('place')
    placePurchase(@Request() req: any, @Body() dto: PlaceOrderDto) {
        return this.ordersService.placeOrder(req.user.id, dto);
    }

    @Get()
    listOrders(@Request() req: any, @Query() dto: ListOrdersDto) {
        return this.ordersService.listOrders(req.user.id, dto);
    }

    // Must be declared before ':purchaseId' — NestJS matches routes top-to-bottom
    // and 'orders/:orderId' must win over ':purchaseId' for paths like /purchases/orders/xxx
    @Get('orders/:orderId')
    getOrderDetail(@Request() req: any, @Param('orderId') orderId: string) {
        return this.ordersService.getOrderDetail(req.user.id, orderId);
    }

    @Get(':purchaseId')
    getPurchase(@Request() req: any, @Param('purchaseId') purchaseId: string) {
        return this.ordersService.getPurchaseDetail(req.user.id, purchaseId);
    }

    @Patch('items/:itemId/cancel')
    cancelItem(
        @Request() req: any,
        @Param('itemId') itemId: string,
        @Body() dto: CancelItemDto,
    ) {
        return this.ordersService.cancelItem(req.user.id, itemId, dto);
    }
}
