import { Injectable, BadRequestException, NotFoundException, Logger, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from '../../auth/services/otp.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordService } from '../../auth/services/password.service';

/**
 * Service to handle WhatsApp number change flow (parallel to mobile-change):
 * - Verify old WhatsApp via OTP
 * - Authorize via email OTP
 * - Authorize via password
 * - Request OTP to new WhatsApp and verify to finalize
 */
@Injectable()
export class WhatsappChangeService {
    private readonly logger = new Logger(WhatsappChangeService.name);
    private readonly OLD_VERIFICATION_WINDOW_MS = parseInt(process.env.MOBILE_CHANGE_WINDOW_MS || String(10 * 60 * 1000), 10); // default 10 minutes

    constructor(
        private prisma: PrismaService,
        private otpService: OtpService,
        private emailVerificationService: EmailVerificationService,
        private passwordService: PasswordService,
    ) { }

    /** Send OTP to user's current (old) WhatsApp */
    async sendOtpToOld(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.whatsappNumber) {
            throw new NotFoundException('User or WhatsApp number not found');
        }

        const otpResult = await this.otpService.createOtp(user.whatsappNumber, 'WHATSAPP_CHANGE');

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent successfully',
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /** Verify OTP sent to old WhatsApp and set a temporary allow window */
    async verifyOldOtpAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.whatsappNumber) {
            throw new NotFoundException('User or WhatsApp number not found');
        }

        await this.otpService.verifyOtp(user.whatsappNumber, code, 'WHATSAPP_CHANGE');

        const expiresAt = new Date(Date.now() + this.OLD_VERIFICATION_WINDOW_MS);

        await this.prisma.user.update({ where: { id: userId }, data: { pendingWhatsappChangeExpiresAt: expiresAt } });

        this.logger.log(`Old WhatsApp verified for user ${userId}, change allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }

    /** Request OTP to be sent to new WhatsApp after old was verified */
    async requestOtpForNewWhatsapp(userId: string, newWhatsapp: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.pendingWhatsappChangeExpiresAt || new Date() > user.pendingWhatsappChangeExpiresAt) {
            throw new BadRequestException('Old WhatsApp verification required or expired');
        }

        if (newWhatsapp === user.whatsappNumber) {
            throw new ConflictException('This is your current WhatsApp number');
        }

        const existing = await this.prisma.user.findFirst({ where: { whatsappNumber: newWhatsapp, NOT: { id: userId } } });
        if (existing) {
            throw new ConflictException('Unable to register this number');
        }

        await this.prisma.user.update({ where: { id: userId }, data: { pendingWhatsapp: newWhatsapp } });

        const otpResult = await this.otpService.createOtp(newWhatsapp, 'WHATSAPP_CHANGE');

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent successfully',
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /** Verify OTP sent to new WhatsApp and finalize change */
    async verifyNewWhatsappAndSave(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.pendingWhatsapp) {
            throw new BadRequestException('No pending WhatsApp change request found');
        }

        await this.otpService.verifyOtp(user.pendingWhatsapp, code, 'WHATSAPP_CHANGE');

        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                whatsappNumber: user.pendingWhatsapp,
                whatsappVerified: true,
                pendingWhatsapp: null,
                pendingWhatsappChangeExpiresAt: null,
            },
            select: { userId: true, whatsappNumber: true, whatsappVerified: true },
        });

        await this.otpService.cleanupOtps(updated.whatsappNumber, 'WHATSAPP_CHANGE');

        this.logger.log(`WhatsApp updated for user ${userId} to ${updated.whatsappNumber}`);

        return { message: 'WhatsApp number updated successfully', user: updated };
    }

    /** Send OTP to the user's registered email to allow WhatsApp change */
    async sendOtpToEmail(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) {
            throw new NotFoundException('User or email not found');
        }

        const otpResult = await this.emailVerificationService.sendEmailOtp(user.email, userId, 'WHATSAPP_CHANGE');

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent successfully',
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /** Verify OTP sent to email and set a temporary window to allow WhatsApp change */
    async verifyEmailOtpAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) {
            throw new NotFoundException('User or email not found');
        }

        await this.emailVerificationService.verifyEmailOtp(user.email, code, userId, 'WHATSAPP_CHANGE');

        const expiresAt = new Date(Date.now() + this.OLD_VERIFICATION_WINDOW_MS);

        await this.prisma.user.update({ where: { id: userId }, data: { pendingWhatsappChangeExpiresAt: expiresAt } });

        this.logger.log(`Email verified for user ${userId} (WhatsApp change), allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }

    /** Verify user's password and open a temporary window to allow WhatsApp change */
    async verifyPasswordAndAllowChange(userId: string, password: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.passwordHash) {
            throw new BadRequestException('User does not have a password set');
        }

        const valid = await this.passwordService.comparePassword(password, user.passwordHash);
        if (!valid) {
            throw new BadRequestException('Invalid password');
        }

        const expiresAt = new Date(Date.now() + this.OLD_VERIFICATION_WINDOW_MS);

        await this.prisma.user.update({ where: { id: userId }, data: { pendingWhatsappChangeExpiresAt: expiresAt } });

        this.logger.log(`Password verified for user ${userId} (WhatsApp change), allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }
}
