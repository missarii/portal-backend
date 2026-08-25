import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AdminAuthService } from '../services/admin-auth.service';

/**
 * Admin JWT Strategy for validating admin JWT tokens
 * Uses 'admin-jwt' as the strategy name to distinguish from user JWT
 */
@Injectable()
export class AdminJwtStrategy extends PassportStrategy(Strategy, 'admin-jwt') {
    constructor(private readonly adminAuthService: AdminAuthService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: process.env.JWT_SECRET || 'your-secret-key',
        });
    }

    /**
     * Validates the JWT payload and returns the admin
     */
    async validate(payload: any) {
        // Ensure this is an admin token
        if (payload.type !== 'admin') {
            throw new UnauthorizedException('Invalid admin token');
        }

        const admin = await this.adminAuthService.validateAdmin(payload.sub);

        if (!admin) {
            throw new UnauthorizedException('Invalid or inactive admin account');
        }

        return {
            id: admin.id,
            adminId: admin.adminId,
            email: admin.email,
            fullName: admin.fullName,
            role: admin.role,
            permissions: admin.permissions,
        };
    }
}
