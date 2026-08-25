import {
    Injectable,
    BadRequestException,
    NotFoundException,
    Logger,
    ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { SellerOtpService } from '../../../../partners-auth/ecommerce/services/seller-otp.service';
import { SellerEmailService } from '../../../../partners-auth/ecommerce/services/seller-email.service';
import { SellerPasswordService } from '../../../../partners-auth/ecommerce/services/seller-password.service';
import { SellerEmailSenderService } from '../../../../partners-auth/ecommerce/services/seller-email-sender.service';
import { SellerSmsService } from '../../../../partners-auth/ecommerce/services/seller-sms.service';

@Injectable()
export class SellerChangePasswordService {
    private readonly logger = new Logger(SellerChangePasswordService.name);

    constructor(
        private prisma: PrismaService,
        private sellerOtpService: SellerOtpService,
        private sellerEmailService: SellerEmailService,
        private sellerPasswordService: SellerPasswordService,
        private sellerEmailSenderService: SellerEmailSenderService,
        private sellerSmsService: SellerSmsService,
    ) {}

    async sendOtpToEmail(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerEmailService.sendAccountChangeEmailOtp(sellerId, 'PASSWORD_CHANGE');

        if (result.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                email: this.maskEmail(seller.email),
                expiresAt: result.expiresAt,
                resendCooldown: result.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent to your registered email address',
            email: this.maskEmail(seller.email),
            expiresAt: result.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    async sendOtpToMobile(sellerId: string, mobile: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerOtpService.createMobileOtp(mobile, 'PASSWORD_CHANGE', sellerId);

        if (result.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                mobile: this.maskMobile(mobile),
                expiresAt: result.expiresAt,
                resendCooldown: result.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent to your registered mobile number',
            mobile: this.maskMobile(mobile),
            expiresAt: result.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    async verifyEmailOtp(sellerId: string, code: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        await this.sellerEmailService.verifyAccountChangeEmailOtp(sellerId, code, 'PASSWORD_CHANGE');

        this.logger.log(`Password change OTP verified via email for seller ${seller.partnerId}`);

        return { message: 'OTP verified successfully. You may now change your password.' };
    }

    async verifyMobileOtp(mobile: string, code: string) {
        await this.sellerOtpService.verifyMobileOtp(mobile, code, 'PASSWORD_CHANGE');

        this.logger.log(`Password change OTP verified via mobile ${this.maskMobile(mobile)}`);

        return { message: 'OTP verified successfully. You may now change your password.' };
    }

    async changePassword(sellerId: string, mobile: string, email: string, newPassword: string, confirmPassword: string) {
        if (newPassword !== confirmPassword) {
            throw new BadRequestException('Passwords do not match');
        }

        const validation = this.sellerPasswordService.validatePasswordStrength(newPassword);
        if (!validation.isValid) {
            throw new BadRequestException(validation.errors.join(', '));
        }

        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const isSame = await this.sellerPasswordService.comparePassword(newPassword, seller.passwordHash);
        if (isSame) throw new ConflictException('Use a different new password');

        // Check a verified PASSWORD_CHANGE OTP exists for this seller
        const verifiedOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                verified: true,
                purpose: 'PASSWORD_CHANGE',
                sellerId,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!verifiedOtp) throw new BadRequestException('Please verify OTP first');

        const { hash, salt } = await this.sellerPasswordService.hashPassword(newPassword);

        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                passwordHash: hash,
                salt,
                lastPasswordChangeAt: new Date(),
            },
        });

        // Cleanup all PASSWORD_CHANGE OTPs for this seller
        await this.prisma.sellerOtp.deleteMany({
            where: { sellerId, purpose: 'PASSWORD_CHANGE' },
        });

        // Send notifications
        try {
            await this.sellerEmailSenderService.sendPasswordChangeNotification(email);
        } catch (e) {
            this.logger.error(`Failed to send password change email notification: ${e.message}`);
        }
        try {
            await this.sellerSmsService.sendPasswordChangeNotification(mobile);
        } catch (e) {
            this.logger.error(`Failed to send password change SMS notification: ${e.message}`);
        }

        this.logger.log(`Password changed successfully for seller ${seller.partnerId}`);

        return { message: 'Password changed successfully' };
    }

    private maskEmail(email: string): string {
        const [local, domain] = email.split('@');
        if (local.length <= 2) return `${local[0]}***@${domain}`;
        return `${local[0]}***${local[local.length - 1]}@${domain}`;
    }

    private maskMobile(mobile: string): string {
        if (mobile.length < 6) return mobile;
        return `${mobile.slice(0, 2)}****${mobile.slice(-3)}`;
    }
}
