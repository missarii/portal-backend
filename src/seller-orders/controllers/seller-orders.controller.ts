import { Controller, Get, Header, Param, Post, Patch, Body, Query, Request, UseGuards, BadRequestException } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerOrdersService } from '../services/seller-orders.service';
import { RejectItemDto } from '../dto/reject-item.dto';
import { ListSellerOrdersDto } from '../dto/list-seller-orders.dto';
import { MarkReadyToShipDto, ReadyToShipDto } from '../dto/ready-to-ship.dto';

@Controller('partners/ecommerce/orders')
@UseGuards(SellerJwtAuthGuard)
export class SellerOrdersController {
    constructor(private readonly sellerOrdersService: SellerOrdersService) {}

    @Get()
    listOrders(@Request() req: any, @Query() dto: ListSellerOrdersDto) {
        return this.sellerOrdersService.listOrders(req.user.id, dto);
    }

    @Get(':orderId')
    getOrderDetail(@Request() req: any, @Param('orderId') orderId: string) {
        return this.sellerOrdersService.getOrderDetail(req.user.id, orderId);
    }

    @Patch(':orderId/items/:itemId/reject')
    rejectItem(
        @Request() req: any,
        @Param('orderId') orderId: string,
        @Param('itemId') itemId: string,
        @Body() dto: RejectItemDto,
    ) {
        return this.sellerOrdersService.rejectItem(req.user.id, orderId, itemId, dto);
    }

    @Post(':orderId/confirm')
    confirm(
        @Request() req: any,
        @Param('orderId') orderId: string,
        @Body() dto: ReadyToShipDto,
    ) {
        return this.sellerOrdersService.confirm(req.user.id, orderId, dto);
    }

    /**
     * Marks order as ready, registers with Koombiyo, transitions to SHIPPED,
     * and enqueues a debounced pickup request.
     * Body: { vehicleType: "BIKE" | "THREE_WHEEL" | "LORRY" }
     */
    @Post(':orderId/ready-to-ship')
    readyToShip(
        @Request() req: any,
        @Param('orderId') orderId: string,
        @Body() dto: MarkReadyToShipDto,
    ) {
        return this.sellerOrdersService.readyToShip(req.user.id, orderId, dto.vehicleType);
    }

    /**
     * Returns a Portal-generated packing slip with full order details.
     * Includes buyer info, items with category names, totals, waybill number, COD amount.
     */
    @Get(':orderId/packing-slip')
    getPackingSlip(
        @Request() req: any,
        @Param('orderId') orderId: string,
    ) {
        return this.sellerOrdersService.getPackingSlip(req.user.id, orderId);
    }

    /**
     * Returns the Koombiyo waybill label (packing slip) for the order.
     * ?format=A6 (default) | POD | THERMAL | DOT
     * Seller must paste this on the parcel before handoff to Koombiyo rider.
     */
    @Get(':orderId/waybill-label')
    @Header('Content-Type', 'application/pdf')
    getWaybillLabel(
        @Request() req: any,
        @Param('orderId') orderId: string,
        @Query('format') format: string,
    ) {
        const allowed = ['POD', 'A6', 'THERMAL', 'DOT'];
        const labelFormat = (format?.toUpperCase() as any) || 'A6';
        if (format && !allowed.includes(labelFormat)) {
            throw new BadRequestException(`Invalid format. Allowed values: ${allowed.join(', ')}`);
        }
        return this.sellerOrdersService.getWaybillLabel(req.user.id, orderId, labelFormat);
    }
}
