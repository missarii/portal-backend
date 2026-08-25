import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { PrismaModule } from '../../prisma/prisma.module';
import { AdminAuthController } from './controllers/admin-auth.controller';
import { AdminAuthService } from './services/admin-auth.service';
import { AdminJwtStrategy } from './strategies/admin-jwt.strategy';

/**
 * Admin Authentication Module
 * Handles admin authentication and JWT token management
 */
@Module({
    imports: [
        PrismaModule,
        PassportModule.register({ defaultStrategy: 'admin-jwt' }),
        JwtModule.register({
            secret: process.env.JWT_SECRET || 'your-secret-key',
            signOptions: {
                expiresIn: 8 * 60 * 60, // 8 hours in seconds
            },
        }),
    ],
    controllers: [AdminAuthController],
    providers: [AdminAuthService, AdminJwtStrategy],
    exports: [AdminAuthService, AdminJwtStrategy],
})
export class AdminAuthModule { }
