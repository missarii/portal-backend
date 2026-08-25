import {
    Injectable,
    BadRequestException,
    NotFoundException,
    Logger,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from '../../auth/services/otp.service';
import { PasswordService } from '../../auth/services/password.service';
import { EmailVerificationService } from '../../user-personal-info/services/email-verification.service';
import { OtpPurpose } from '@prisma/client';

/**
 * Service for handling password change operations for authenticated users
 * Uses the same OTP pattern as email/mobile/whatsapp change flows
 */
@Injectable()
export class ChangePasswordService {
    private readonly logger = new Logger(ChangePasswordService.name);

    constructor(
        private prisma: PrismaService,
        private otpService: OtpService,
        private passwordService: PasswordService,
        private emailVerificationService: EmailVerificationService,
    ) { }

    /**
     * Send OTP to user's email for password change verification
     * Uses EmailVerificationService - stores actual email in OTP table
     */
    async sendOtpToEmail(id: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        if (!user.email) {
            throw new BadRequestException('No email address registered. Please add an email first.');
        }

        // Use EmailVerificationService with PASSWORD_CHANGE purpose
        const otpResult = await this.emailVerificationService.sendEmailOtp(user.email, id, 'PASSWORD_CHANGE');

        this.logger.log(`Password change OTP sent to email for user ${user.userId}`);

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                email: user.email,
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent to your registered email address',
            email: user.email,
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /**
     * Send OTP to user's mobile for password change verification
     * Uses OtpService - stores actual mobile in OTP table
     */
    async sendOtpToMobile(id: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        if (!user.mobile) {
            throw new BadRequestException('No mobile number registered.');
        }

        // Use OtpService with PASSWORD_CHANGE purpose
        const otpResult = await this.otpService.createOtp(user.mobile, 'PASSWORD_CHANGE');

        this.logger.log(`Password change OTP sent to mobile for user ${user.userId}`);

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                mobile: user.mobile,
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent to your registered mobile number',
            mobile: user.mobile,
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /**
     * Verify email OTP for password change
     */
    async verifyEmailOtp(id: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        if (!user.email) {
            throw new BadRequestException('No email address registered.');
        }

        // Verify OTP using email with PASSWORD_CHANGE purpose
        const otp = await this.prisma.otp.findFirst({
            where: {
                mobile: user.email, // Email is stored in mobile field
                code,
                purpose: 'PASSWORD_CHANGE',
                verified: false,
                userId: id,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            throw new BadRequestException('Invalid OTP code');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code you entered has expired');
        }

        // Mark OTP as verified
        await this.prisma.otp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        this.logger.log(`Password change OTP verified for user ${user.userId} via email`);

        return {
            message: 'OTP verified successfully. You may now change your password.',
            method: 'email',
        };
    }

    /**
     * Verify mobile OTP for password change
     */
    async verifyMobileOtp(id: string, code: string) {
        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        if (!user.mobile) {
            throw new BadRequestException('No mobile number registered.');
        }

        // Use OtpService to verify with PASSWORD_CHANGE purpose
        await this.otpService.verifyOtp(user.mobile, code, 'PASSWORD_CHANGE');

        this.logger.log(`Password change OTP verified for user ${user.userId} via mobile`);

        return {
            message: 'OTP verified successfully. You may now change your password.',
            method: 'mobile',
        };
    }

    /**
     * Change password after OTP verification
     */
    async changePassword(id: string, newPassword: string, confirmPassword: string) {
        // Verify passwords match
        if (newPassword !== confirmPassword) {
            throw new BadRequestException('Password does not match');
        }

        // Validate password strength
        const validation = this.passwordService.validatePasswordStrength(newPassword);
        if (!validation.isValid) {
            throw new BadRequestException(validation.errors.join(', '));
        }

        const user = await this.prisma.user.findUnique({ where: { id } });
        if (!user) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        // Check if new password is same as old password
        if (user.passwordHash) {
            const isSamePassword = await this.passwordService.comparePassword(newPassword, user.passwordHash);
            if (isSamePassword) {
                throw new ConflictException('Use a different new password');
            }
        }

        // Check if OTP was verified with PASSWORD_CHANGE purpose (check both email and mobile paths)
        const otpOrConditions: { mobile: string; userId?: string }[] = [];
        if (user.email) otpOrConditions.push({ mobile: user.email, userId: id });
        if (user.mobile) otpOrConditions.push({ mobile: user.mobile });

        const verifiedOtp = otpOrConditions.length > 0
            ? await this.prisma.otp.findFirst({
                where: { verified: true, purpose: 'PASSWORD_CHANGE', OR: otpOrConditions },
                orderBy: { createdAt: 'desc' },
            })
            : null;

        if (!verifiedOtp) {
            throw new BadRequestException('Please verify OTP first');
        }

        // Hash new password
        const { hash, salt } = await this.passwordService.hashPassword(newPassword);

        // Update user password
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                passwordHash: hash,
                salt,
            },
        });

        // Clean up PASSWORD_CHANGE OTPs for this user's email and mobile
        if (user.email) {
            await this.prisma.otp.deleteMany({ where: { mobile: user.email, purpose: 'PASSWORD_CHANGE' } });
        }
        if (user.mobile) {
            await this.prisma.otp.deleteMany({ where: { mobile: user.mobile, purpose: 'PASSWORD_CHANGE' } });
        }

        this.logger.log(`Password changed successfully for user ${user.userId}`);

        return {
            message: 'Password changed successfully',
            user: {
                id: user.userId,
                mobile: user.mobile,
                email: user.email,
            },
        };
    }

    /**
     * Mask email for display (e.g., j***@example.com)
     */
    private maskEmail(email: string): string {
        const [local, domain] = email.split('@');
        if (local.length <= 2) {
            return `${local[0]}***@${domain}`;
        }
        return `${local[0]}***${local[local.length - 1]}@${domain}`;
    }

    /**
     * Mask mobile for display (e.g., 77****567)
     */
    private maskMobile(mobile: string): string {
        if (mobile.length < 6) return mobile;
        return `${mobile.slice(0, 2)}****${mobile.slice(-3)}`;
    }
}
