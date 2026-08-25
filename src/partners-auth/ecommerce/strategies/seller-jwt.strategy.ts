import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * JWT Strategy for validating Seller/Partner JWT tokens
 * Uses a separate strategy name 'seller-jwt' to distinguish from buyer tokens
 */
@Injectable()
export class SellerJwtStrategy extends PassportStrategy(Strategy, 'seller-jwt') {
    constructor(private prisma: PrismaService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: process.env.JWT_SECRET || 'your-secret-key',
        });
    }

    /**
     * Validates the JWT payload and returns the seller
     * Only accepts tokens with type: 'seller'
     */
    async validate(payload: any) {
        // Verify this is a seller token
        if (payload.type !== 'seller') {
            throw new UnauthorizedException('Invalid token type');
        }

        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: payload.sub },
        });

        if (!seller) {
            throw new UnauthorizedException('Seller account not found');
        }

        if (seller.status !== 'ACTIVE') {
            throw new UnauthorizedException('Seller account is not active');
        }

        return {
            id: seller.id,
            partnerId: seller.partnerId,
            mobile: seller.mobile,
            email: seller.email,
            mobileVerified: seller.mobileVerified,
            emailVerified: seller.emailVerified,
            isRegistrationComplete: seller.isRegistrationComplete,
            type: 'seller',
        };
    }
}
