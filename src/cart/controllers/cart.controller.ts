import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
    NotFoundException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CartService } from '../services/cart.service';
import { CartValidationService } from '../services/cart-validation.service';
import { AddCartItemDto, UpdateCartItemDto, CheckoutPreviewDto, BulkAddCartItemsDto, DeleteCartItemsDto, CheckoutUpdateQuantityDto } from '../dto/cart.dto';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
    constructor(
        private readonly cartService: CartService,
        private readonly cartValidationService: CartValidationService,
    ) {}

    /** GET /cart */
    @Get()
    getCart(@Request() req: any) {
        return this.cartService.getCart(req.user.id);
    }

    /** POST /cart/items */
    @Post('items')
    addItem(@Request() req: any, @Body() dto: AddCartItemDto) {
        return this.cartService.addItem(req.user.id, dto);
    }

    /** POST /cart/items/bulk — WHOLESALE_VARIABLE only */
    @Post('items/bulk')
    addItemsBulk(@Request() req: any, @Body() dto: BulkAddCartItemsDto) {
        return this.cartService.addItemsBulk(req.user.id, dto);
    }

    /** PATCH /cart/items/:itemId */
    @Patch('items/:itemId')
    updateQuantity(
        @Request() req: any,
        @Param('itemId') itemId: string,
        @Body() dto: UpdateCartItemDto,
    ) {
        return this.cartService.updateQuantity(req.user.id, itemId, dto);
    }

    /**
     * POST /cart/items/:cartItemId/move-to-wishlist
     * Moves a cart item to the wishlist and removes it from the cart.
     * The cart item is always removed regardless of wishlist outcome.
     * wishlistStatus: "added" | "already_in_wishlist" | "product_unavailable"
     */
    @Post('items/:cartItemId/move-to-wishlist')
    @HttpCode(HttpStatus.OK)
    moveToWishlist(@Request() req: any, @Param('cartItemId') cartItemId: string) {
        return this.cartService.moveToWishlist(req.user.id, cartItemId);
    }

    /** DELETE /cart/items/:itemId */
    @Delete('items/:itemId')
    @HttpCode(HttpStatus.NO_CONTENT)
    removeItem(@Request() req: any, @Param('itemId') itemId: string) {
        return this.cartService.removeItem(req.user.id, itemId);
    }

    /** DELETE /cart/items — bulk delete selected items */
    @Delete('items')
    @HttpCode(HttpStatus.NO_CONTENT)
    removeItems(@Request() req: any, @Body() dto: DeleteCartItemsDto) {
        return this.cartService.removeItems(req.user.id, dto.cartItemIds);
    }

    /** DELETE /cart */
    @Delete()
    @HttpCode(HttpStatus.NO_CONTENT)
    clearCart(@Request() req: any) {
        return this.cartService.clearCart(req.user.id);
    }

    /**
     * POST /cart/checkout/preview
     * Server-side price + shipping computation for selected items.
     * Frontend sends this just before proceeding to checkout.
     */
    @Post('checkout/preview')
    @HttpCode(HttpStatus.OK)
    checkoutPreview(@Request() req: any, @Body() dto: CheckoutPreviewDto) {
        return this.cartService.getCheckoutPreview(req.user.id, dto);
    }

    /**
     * PATCH /cart/checkout/items/:itemId
     * Update quantity of an item from the checkout page.
     * Same behavior as PATCH /cart/items/:itemId.
     */
    @Patch('checkout/items/:itemId')
    @HttpCode(HttpStatus.OK)
    updateCheckoutQuantity(
        @Request() req: any,
        @Param('itemId') itemId: string,
        @Body() dto: CheckoutUpdateQuantityDto,
    ) {
        return this.cartService.updateCheckoutQuantity(req.user.id, itemId, dto);
    }

    // ─── Cart changes (product availability / order changes) ─────────────────

    /**
     * GET /cart/changes
     * Returns aggregated unread CartValidationLog for the buyer's cart.
     * Frontend uses this to render "Product Availability" and "Order Changes" screens.
     */
    @Get('changes')
    async getChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return null;
        return this.cartValidationService.getChanges(cart.id);
    }

    /**
     * POST /cart/changes/acknowledge
     * Marks ALL unread change logs as read (both screens dismissed at once).
     */
    @Post('changes/acknowledge')
    @HttpCode(HttpStatus.NO_CONTENT)
    async acknowledgeChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.acknowledgeChanges(cart.id);
    }

    /**
     * POST /cart/changes/availability/acknowledge
     * Marks only the Product Availability section as read.
     * Order Changes banner remains if order changes still exist.
     */
    @Post('changes/availability/acknowledge')
    @HttpCode(HttpStatus.NO_CONTENT)
    async acknowledgeAvailabilityChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.acknowledgeAvailabilityChanges(cart.id);
    }

    /**
     * POST /cart/changes/order/acknowledge
     * Marks only the Order Changes section as read.
     * Product Availability banner remains if availability changes still exist.
     */
    @Post('changes/order/acknowledge')
    @HttpCode(HttpStatus.NO_CONTENT)
    async acknowledgeOrderChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.acknowledgeOrderChanges(cart.id);
    }

    /**
     * DELETE /cart/changes
     * Clears ALL change logs for the buyer's cart.
     */
    @Delete('changes')
    @HttpCode(HttpStatus.NO_CONTENT)
    async clearChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.clearChanges(cart.id);
    }

    /**
     * DELETE /cart/changes/availability
     * Clears only the "Product Availability" section (removed items: unavailable,
     * holiday mode, out of stock, variant unavailable) from unread change logs.
     * Used when the buyer dismisses the Product Availability screen.
     */
    @Delete('changes/availability')
    @HttpCode(HttpStatus.NO_CONTENT)
    async clearAvailabilityChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.clearAvailabilityChanges(cart.id);
    }

    /**
     * DELETE /cart/changes/order
     * Clears only the "Order Changes" section (price changes, quantity reductions,
     * MOQ flags) from unread change logs.
     * Used when the buyer dismisses the Order Changes screen.
     */
    @Delete('changes/order')
    @HttpCode(HttpStatus.NO_CONTENT)
    async clearOrderChanges(@Request() req: any) {
        const cart = await this.cartService.findCart(req.user.id);
        if (!cart) return;
        await this.cartValidationService.clearOrderChanges(cart.id);
    }
}
