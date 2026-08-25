import { Injectable, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT Authentication Guard for Seller/Partner routes
 * Uses 'seller-jwt' strategy to protect seller-only endpoints
 * 
 * Usage:
 * @UseGuards(SellerJwtAuthGuard)
 * @Get('profile')
 * getProfile(@Req() req) {
 *   return req.user; // Contains seller data
 * }
 */
@Injectable()
export class SellerJwtAuthGuard extends AuthGuard('seller-jwt') {
    canActivate(context: ExecutionContext) {
        return super.canActivate(context);
    }
}
