import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { AdminLoginDto } from '../dto/admin-login.dto';
import * as crypto from 'crypto';

/**
 * Admin Authentication Service
 * Handles admin login and JWT token generation
 */
@Injectable()
export class AdminAuthService {
    private readonly logger = new Logger(AdminAuthService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: JwtService,
    ) { }

    /**
     * Hash password using SHA256 with salt (matching seed script)
     */
    private hashPassword(password: string, salt: string): string {
        return crypto.createHash('sha256').update(password + salt).digest('hex');
    }

    /**
     * Validate admin credentials and return JWT token
     */
    async login(dto: AdminLoginDto): Promise<{
        message: string;
        admin: {
            adminId: string;
            email: string;
            fullName: string;
            role: string;
            permissions: string[];
        };
        token: string;
    }> {
        const { email, password } = dto;

        // Find admin by email
        const admin = await this.prisma.adminUser.findUnique({
            where: { email: email.toLowerCase() },
        });

        if (!admin) {
            this.logger.warn(`Login attempt with invalid email: ${email}`);
            throw new UnauthorizedException('Incorrect email or password');
        }

        // Check if admin is active
        if (!admin.isActive) {
            this.logger.warn(`Login attempt for inactive admin: ${admin.adminId}`);
            throw new UnauthorizedException('Your account has been deactivated. Please contact support.');
        }

        // Verify password
        const hashedPassword = this.hashPassword(password, admin.salt);
        if (hashedPassword !== admin.passwordHash) {
            this.logger.warn(`Failed login attempt for admin: ${admin.adminId}`);
            throw new UnauthorizedException('Incorrect email or password');
        }

        // Update last login
        await this.prisma.adminUser.update({
            where: { id: admin.id },
            data: { lastLoginAt: new Date() },
        });

        // Generate JWT token with admin-specific payload
        const token = this.jwtService.sign(
            {
                sub: admin.id,
                adminId: admin.adminId,
                email: admin.email,
                role: admin.role,
                permissions: admin.permissions,
                type: 'admin', // Distinguish from user tokens
            },
            {
                expiresIn: 8 * 60 * 60, // 8 hours in seconds
            },
        );

        this.logger.log(`Admin logged in successfully: ${admin.adminId}`);

        return {
            message: 'Login successful',
            admin: {
                adminId: admin.adminId,
                email: admin.email,
                fullName: admin.fullName,
                role: admin.role,
                permissions: admin.permissions,
            },
            token,
        };
    }

    /**
     * Get admin profile by ID
     */
    async getProfile(adminDbId: string): Promise<{
        adminId: string;
        email: string;
        mobile: string | null;
        fullName: string;
        role: string;
        permissions: string[];
        lastLoginAt: Date | null;
        createdAt: Date;
    }> {
        const admin = await this.prisma.adminUser.findUnique({
            where: { id: adminDbId },
        });

        if (!admin) {
            throw new UnauthorizedException('Admin not found');
        }

        return {
            adminId: admin.adminId,
            email: admin.email,
            mobile: admin.mobile,
            fullName: admin.fullName,
            role: admin.role,
            permissions: admin.permissions,
            lastLoginAt: admin.lastLoginAt,
            createdAt: admin.createdAt,
        };
    }

    /**
     * Admin logout - logs the logout event
     */
    async logout(adminDbId: string): Promise<{
        message: string;
    }> {
        const admin = await this.prisma.adminUser.findUnique({
            where: { id: adminDbId },
            select: {
                adminId: true,
                email: true,
            },
        });

        if (!admin) {
            throw new UnauthorizedException('Admin not found');
        }

        this.logger.log(`Admin logged out: ${admin.adminId}`);

        return {
            message: 'Logout successful',
        };
    }

    /**
     * Validate admin by database ID (used by JWT strategy)
     */
    async validateAdmin(adminDbId: string): Promise<{
        id: string;
        adminId: string;
        email: string;
        fullName: string;
        role: string;
        permissions: string[];
        isActive: boolean;
    } | null> {
        const admin = await this.prisma.adminUser.findUnique({
            where: { id: adminDbId },
            select: {
                id: true,
                adminId: true,
                email: true,
                fullName: true,
                role: true,
                permissions: true,
                isActive: true,
            },
        });

        if (!admin || !admin.isActive) {
            return null;
        }

        return admin;
    }
}
