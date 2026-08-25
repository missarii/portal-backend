import {
    Injectable,
    UnauthorizedException,
    Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PrismaService } from '../../../prisma/prisma.service';
import { CpLoginDto } from '../dto/cp-login.dto';
import { CpChangePasswordDto } from '../dto/cp-change-password.dto';

@Injectable()
export class ControlPanelAuthService {
    private readonly logger = new Logger(ControlPanelAuthService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly jwtService: JwtService,
        private readonly config: ConfigService,
    ) {}

    private hashPassword(password: string, salt: string): string {
        return crypto.createHash('sha256').update(password + salt).digest('hex');
    }

    async login(dto: CpLoginDto) {
        const user = await this.prisma.controlPanelUser.findUnique({
            where: { email: dto.email.toLowerCase() },
        });

        if (!user) {
            throw new UnauthorizedException('Incorrect email or password');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Your account is deactivated. Contact the platform owner.');
        }

        const hash = this.hashPassword(dto.password, user.salt);
        if (hash !== user.passwordHash) {
            this.logger.warn(`Failed login attempt for control panel: ${dto.email}`);
            throw new UnauthorizedException('Incorrect email or password');
        }

        await this.prisma.controlPanelUser.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
        });

        const payload = { sub: user.id, type: 'control-panel' };
        const secret = this.config.get<string>('CONTROL_PANEL_JWT_SECRET');
        const expiresIn = this.config.get<string>('CONTROL_PANEL_JWT_EXPIRES_IN') ?? '8h';

        const token = this.jwtService.sign(payload, { secret, expiresIn: expiresIn as any });

        return {
            token,
            user: {
                id: user.id,
                userId: user.userId,
                email: user.email,
                fullName: user.fullName,
            },
        };
    }

    async getProfile(userId: string) {
        const user = await this.prisma.controlPanelUser.findUnique({
            where: { id: userId },
            select: {
                id: true,
                userId: true,
                email: true,
                fullName: true,
                isActive: true,
                lastLoginAt: true,
            },
        });

        if (!user || !user.isActive) {
            throw new UnauthorizedException('Account not found or deactivated');
        }

        return user;
    }

    async changePassword(userId: string, dto: CpChangePasswordDto) {
        const user = await this.prisma.controlPanelUser.findUnique({
            where: { id: userId },
        });

        if (!user) throw new UnauthorizedException('User not found');

        const currentHash = this.hashPassword(dto.currentPassword, user.salt);
        if (currentHash !== user.passwordHash) {
            throw new UnauthorizedException('Current password is incorrect');
        }

        if (dto.currentPassword === dto.newPassword) {
            throw new UnauthorizedException('New password must differ from current password');
        }

        const newSalt = crypto.randomBytes(16).toString('hex');
        const newHash = this.hashPassword(dto.newPassword, newSalt);

        await this.prisma.controlPanelUser.update({
            where: { id: userId },
            data: {
                passwordHash: newHash,
                salt: newSalt,
                lastPasswordChangeAt: new Date(),
            },
        });

        return { message: 'Password changed successfully' };
    }

    async validateUser(userId: string) {
        return this.prisma.controlPanelUser.findUnique({
            where: { id: userId, isActive: true },
            select: { id: true, userId: true, email: true, fullName: true },
        });
    }
}
