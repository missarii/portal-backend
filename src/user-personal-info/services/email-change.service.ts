import { Injectable, BadRequestException, NotFoundException, Logger, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from '../../auth/services/otp.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordService } from '../../auth/services/password.service';

/**
 * Service to handle email change flow with three authorization methods:
 * 1) Verify old email (OTP to current email)
 * 2) Verify via current mobile (OTP to current mobile)
 * 3) Verify via password
 * After authorization user can request OTP to new email and verify to finalize change
 */
@Injectable()
export class EmailChangeService {
    private readonly logger = new Logger(EmailChangeService.name);
    private readonly WINDOW_MS = parseInt(process.env.MOBILE_CHANGE_WINDOW_MS || String(10 * 60 * 1000), 10); // 10 minutes

    constructor(
        private prisma: PrismaService,
        private otpService: OtpService,
        private emailVerificationService: EmailVerificationService,
        private passwordService: PasswordService,
    ) { }

    /** Send OTP to user's current (old) email */
    async sendOtpToOldEmail(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) throw new NotFoundException('User or email not found');

        const otpResult = await this.emailVerificationService.sendEmailOtp(user.email, userId, 'EMAIL_CHANGE');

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

    /** Verify OTP sent to old email and open window to allow change */
    async verifyOldEmailAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) throw new NotFoundException('User or email not found');

        await this.emailVerificationService.verifyEmailOtp(user.email, code, userId, 'EMAIL_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.user.update({ where: { id: userId }, data: { pendingEmailChangeExpiresAt: expiresAt } });

        this.logger.log(`Old email verified for user ${userId}, change allowed until ${expiresAt.toISOString()}`);
        return { expiresAt };
    }

    /** Send OTP to current mobile to authorize email change */
    async sendOtpToCurrentMobile(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) throw new NotFoundException('User or mobile not found');

        const otpResult = await this.otpService.createOtp(user.mobile, 'EMAIL_CHANGE');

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

    /** Verify OTP sent to current mobile and open window to allow change */
    async verifyMobileOtpAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) throw new NotFoundException('User or mobile not found');

        await this.otpService.verifyOtp(user.mobile, code, 'EMAIL_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.user.update({ where: { id: userId }, data: { pendingEmailChangeExpiresAt: expiresAt } });

        this.logger.log(`Mobile verified for user ${userId}, email change allowed until ${expiresAt.toISOString()}`);
        return { expiresAt };
    }

    /** Verify user's password and open window to allow change */
    async verifyPasswordAndAllowChange(userId: string, password: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');
        if (!user.passwordHash) throw new BadRequestException('User does not have a password set');

        const valid = await this.passwordService.comparePassword(password, user.passwordHash);
        if (!valid) throw new BadRequestException('Invalid password');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.user.update({ where: { id: userId }, data: { pendingEmailChangeExpiresAt: expiresAt } });

        this.logger.log(`Password verified for user ${userId}, email change allowed until ${expiresAt.toISOString()}`);
        return { expiresAt };
    }

    /** Request OTP to new email after authorization window is active */
    async requestOtpForNewEmail(userId: string, newEmail: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.pendingEmailChangeExpiresAt || new Date() > user.pendingEmailChangeExpiresAt) {
            throw new BadRequestException('Authorization required or expired');
        }

        // reject if newEmail equals current
        if (newEmail === user.email) throw new ConflictException('This is your current email');

        // check not used by another user
        const existing = await this.prisma.user.findFirst({ where: { email: newEmail, NOT: { id: userId } } });
        if (existing) throw new ConflictException('Unable to register this email');

        // store pendingEmail and send OTP with EMAIL_CHANGE purpose
        await this.prisma.user.update({ where: { id: userId }, data: { pendingEmail: newEmail } });

        const otpResult = await this.emailVerificationService.sendEmailOtp(newEmail, userId, 'EMAIL_CHANGE');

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

    /** Verify OTP sent to new email and finalize change */
    async verifyNewEmailAndSave(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.pendingEmail) throw new BadRequestException('No pending email change request found');

        // verify OTP for pendingEmail with EMAIL_CHANGE purpose
        await this.emailVerificationService.verifyEmailOtp(user.pendingEmail, code, userId, 'EMAIL_CHANGE');

        // update user email and clear pending fields
        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                email: user.pendingEmail,
                emailVerified: true,
                pendingEmail: null,
                pendingEmailChangeExpiresAt: null,
            },
            select: { userId: true, email: true, emailVerified: true },
        });

        // cleanup EMAIL_CHANGE OTPs for the new email
        await this.otpService.cleanupOtps(updated.email, 'EMAIL_CHANGE');

        this.logger.log(`Email updated for user ${userId} to ${updated.email}`);
        return { message: 'Email updated successfully', user: updated };
    }
}
