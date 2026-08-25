import {
    Controller,
    Get,
    Post,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { WishlistService } from '../services/wishlist.service';
import { AddWishlistItemDto, WishlistQueryDto } from '../dto/wishlist.dto';

@Controller('wishlist')
@UseGuards(JwtAuthGuard)
export class WishlistController {
    constructor(private readonly wishlistService: WishlistService) {}

    /**
     * GET /wishlist
     * Get user's wishlist with optional search (q) and date filter.
     * filter: ALL | LAST_1_MONTH | LAST_3_MONTH | LAST_6_MONTH
     * year: e.g. 2025 — overrides filter when provided
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    getWishlist(@Request() req: any, @Query() query: WishlistQueryDto) {
        return this.wishlistService.getWishlist(req.user.id, query);
    }

    /**
     * GET /wishlist/count
     * Total count of wishlisted items — used for the badge icon.
     */
    @Get('count')
    @HttpCode(HttpStatus.OK)
    getCount(@Request() req: any) {
        return this.wishlistService.getCount(req.user.id);
    }

    /**
     * GET /wishlist/check/:productId
     * Check if a specific product is in the wishlist.
     * Accepts either the internal UUID or the formatted productId (e.g. PROD-LK-XXXXXXX).
     */
    @Get('check/:productId')
    @HttpCode(HttpStatus.OK)
    checkWishlisted(@Request() req: any, @Param('productId') productId: string) {
        return this.wishlistService.checkWishlisted(req.user.id, productId);
    }

    /**
     * POST /wishlist/items
     * Add a product to the wishlist.
     * Auto-creates the wishlist if this is the user's first item.
     */
    @Post('items')
    @HttpCode(HttpStatus.CREATED)
    addItem(@Request() req: any, @Body() dto: AddWishlistItemDto) {
        return this.wishlistService.addItem(req.user.id, dto);
    }

    /**
     * DELETE /wishlist/items/:productId
     * Remove a product from the wishlist by productId (UUID or formatted ID).
     */
    @Delete('items/:productId')
    @HttpCode(HttpStatus.OK)
    removeItem(@Request() req: any, @Param('productId') productId: string) {
        return this.wishlistService.removeItem(req.user.id, productId);
    }
}
