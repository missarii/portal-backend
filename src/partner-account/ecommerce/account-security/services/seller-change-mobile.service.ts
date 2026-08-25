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

@Injectable()
export class SellerChangeMobileService {
    private readonly logger = new Logger(SellerChangeMobileService.name);
    private readonly WINDOW_MS = parseInt(process.env.MOBILE_CHANGE_WINDOW_MS || String(10 * 60 * 1000), 10);

    constructor(
        private prisma: PrismaService,
        private sellerOtpService: SellerOtpService,
        private sellerEmailService: SellerEmailService,
        private sellerPasswordService: SellerPasswordService,
    ) {}

    // Step 1 Option A — send OTP to current mobile
    async sendOtpToCurrentMobile(sellerId: string, mobile: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerOtpService.createMobileOtp(mobile, 'MOBILE_CHANGE', sellerId);

        if (result.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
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

    // Step 1 Option B — send OTP to current email
    async sendOtpToEmail(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerEmailService.sendAccountChangeEmailOtp(sellerId, 'MOBILE_CHANGE');

        if (result.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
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

    // Step 2 Option A — verify current mobile OTP → opens window
    async verifyCurrentMobileOtp(sellerId: string, mobile: string, code: string) {
        await this.sellerOtpService.verifyMobileOtp(mobile, code, 'MOBILE_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingMobileChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Mobile change authorized via current mobile for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new mobile number.', expiresAt };
    }

    // Step 2 Option B — verify email OTP → opens window
    async verifyEmailOtp(sellerId: string, code: string) {
        await this.sellerEmailService.verifyAccountChangeEmailOtp(sellerId, code, 'MOBILE_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingMobileChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Mobile change authorized via email for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new mobile number.', expiresAt };
    }

    // Step 2 Option C — verify password → opens window
    async verifyPassword(sellerId: string, password: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const valid = await this.sellerPasswordService.comparePassword(password, seller.passwordHash);
        if (!valid) throw new BadRequestException('Incorrect password');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingMobileChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Mobile change authorized via password for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new mobile number.', expiresAt };
    }

    // Step 3 — submit new mobile, send OTP to it
    async requestNewMobile(sellerId: string, newMobile: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        if (!seller.pendingMobileChangeExpiresAt || new Date() > seller.pendingMobileChangeExpiresAt) {
            throw new BadRequestException('Identity verification required or expired. Please start over.');
        }

        if (newMobile === seller.mobile) {
            throw new ConflictException('This is already your registered mobile number');
        }

        const existing = await this.prisma.sellerAccount.findFirst({
            where: { mobile: newMobile, NOT: { id: sellerId } },
        });
        if (existing) throw new ConflictException('Unable to register this mobile number');

        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingMobile: newMobile },
        });

        const result = await this.sellerOtpService.createMobileOtp(newMobile, 'MOBILE_CHANGE', sellerId);

        if (result.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                expiresAt: result.expiresAt,
                resendCooldown: result.remainingSeconds,
            };
        }

        return {
            message: 'OTP sent to your new mobile number',
            mobile: this.maskMobile(newMobile),
            expiresAt: result.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    // Step 4 — verify new mobile OTP and finalize
    async verifyNewMobile(sellerId: string, code: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        if (!seller.pendingMobile) {
            throw new BadRequestException('No pending mobile change request found');
        }

        await this.sellerOtpService.verifyMobileOtp(seller.pendingMobile, code, 'MOBILE_CHANGE');

        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                mobile: seller.pendingMobile,
                mobileVerified: true,
                pendingMobile: null,
                pendingMobileChangeExpiresAt: null,
            },
        });

        // Cleanup all MOBILE_CHANGE OTPs for this seller
        await this.prisma.sellerOtp.deleteMany({
            where: { sellerId, purpose: 'MOBILE_CHANGE' },
        });

        this.logger.log(`Mobile number updated successfully for seller ${seller.partnerId}`);

        return { message: 'Mobile number updated successfully' };
    }

    private maskMobile(mobile: string): string {
        if (mobile.length < 6) return mobile;
        return `${mobile.slice(0, 2)}****${mobile.slice(-3)}`;
    }

    private maskEmail(email: string): string {
        const [local, domain] = email.split('@');
        if (local.length <= 2) return `${local[0]}***@${domain}`;
        return `${local[0]}***${local[local.length - 1]}@${domain}`;
    }
}
