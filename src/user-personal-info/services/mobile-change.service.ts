import { Injectable, BadRequestException, NotFoundException, Logger, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from '../../auth/services/otp.service';
import { EmailVerificationService } from './email-verification.service';
import { PasswordService } from '../../auth/services/password.service';

/**
 * Service to handle mobile change flow:
 * 1) Verify old number by OTP
 * 2) Accept new number and send OTP to new number
 * 3) Verify new number OTP and persist change
 */
@Injectable()
export class MobileChangeService {
    private readonly logger = new Logger(MobileChangeService.name);
    // how long old verification allows new number set (ms)
    private readonly OLD_VERIFICATION_WINDOW_MS = parseInt(process.env.MOBILE_CHANGE_WINDOW_MS || String(10 * 60 * 1000), 10); // default 10 minutes

    constructor(
        private prisma: PrismaService,
        private otpService: OtpService,
        private emailVerificationService: EmailVerificationService,
        private passwordService: PasswordService,
    ) { }

    /** Send OTP to user's current (old) mobile */
    async sendOtpToOld(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) {
            throw new NotFoundException('User or mobile number not found');
        }

        const otpResult = await this.otpService.createOtp(user.mobile, 'MOBILE_CHANGE');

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

    /** Verify OTP sent to old mobile and set a temporary allow window */
    async verifyOldOtpAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.mobile) {
            throw new NotFoundException('User or mobile number not found');
        }

        // verify OTP for current mobile with MOBILE_CHANGE purpose
        await this.otpService.verifyOtp(user.mobile, code, 'MOBILE_CHANGE');

        const expiresAt = new Date(Date.now() + this.OLD_VERIFICATION_WINDOW_MS);

        await this.prisma.user.update({
            where: { id: userId },
            data: { pendingMobileChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Old mobile verified for user ${userId}, change allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }

    /** Request OTP to be sent to new mobile after old was verified */
    async requestOtpForNewMobile(userId: string, newMobile: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        // if user already has a mobile, require old-number verification first
        if (user.mobile && (!user.pendingMobileChangeExpiresAt || new Date() > user.pendingMobileChangeExpiresAt)) {
            throw new BadRequestException('Old mobile verification required or expired');
        }

        // reject if the new mobile is the same as the current mobile
        if (newMobile === user.mobile) {
            throw new ConflictException('This is your current mobile number');
        }

        // check new mobile not used by another user
        const existing = await this.prisma.user.findFirst({ where: { mobile: newMobile, NOT: { id: userId } } });
        if (existing) {
            throw new ConflictException('Unable to register this number');
        }

        // store pendingMobile on user and send OTP with MOBILE_CHANGE purpose
        await this.prisma.user.update({ where: { id: userId }, data: { pendingMobile: newMobile } });

        const otpResult = await this.otpService.createOtp(newMobile, 'MOBILE_CHANGE');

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

    /** Send OTP to the user's registered email to allow mobile change (email-based authorization) */
    async sendOtpToEmail(userId: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) {
            throw new NotFoundException('User or email not found');
        }

        const otpResult = await this.emailVerificationService.sendEmailOtp(user.email, userId, 'MOBILE_CHANGE');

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

    /** Verify user's password and open a temporary window to allow mobile change */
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

        await this.prisma.user.update({ where: { id: userId }, data: { pendingMobileChangeExpiresAt: expiresAt } });

        this.logger.log(`Password verified for user ${userId}, change allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }

    /** Verify OTP sent to email and set a temporary window to allow mobile change */
    async verifyEmailOtpAndAllowChange(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.email) {
            throw new NotFoundException('User or email not found');
        }

        // verify OTP for user's email with MOBILE_CHANGE purpose
        await this.emailVerificationService.verifyEmailOtp(user.email, code, userId, 'MOBILE_CHANGE');

        const expiresAt = new Date(Date.now() + this.OLD_VERIFICATION_WINDOW_MS);

        await this.prisma.user.update({ where: { id: userId }, data: { pendingMobileChangeExpiresAt: expiresAt } });

        this.logger.log(`Email verified for user ${userId}, change allowed until ${expiresAt.toISOString()}`);

        return { expiresAt };
    }

    /** Verify OTP sent to new mobile and finalize change */
    async verifyNewMobileAndSave(userId: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw new NotFoundException('Please enter a valid email or phone');

        if (!user.pendingMobile) {
            throw new BadRequestException('No pending mobile change request found');
        }

        // verify OTP for pendingMobile with MOBILE_CHANGE purpose
        await this.otpService.verifyOtp(user.pendingMobile, code, 'MOBILE_CHANGE');

        // update user mobile and clear pending fields
        const updated = await this.prisma.user.update({
            where: { id: userId },
            data: {
                mobile: user.pendingMobile,
                mobileVerified: true,
                pendingMobile: null,
                pendingMobileChangeExpiresAt: null,
            },
            select: { userId: true, mobile: true, mobileVerified: true },
        });

        // cleanup MOBILE_CHANGE OTPs for the new mobile
        await this.otpService.cleanupOtps(updated.mobile, 'MOBILE_CHANGE');

        this.logger.log(`Mobile updated for user ${userId} to ${updated.mobile}`);

        return { message: 'Mobile number updated successfully', user: updated };
    }
}
