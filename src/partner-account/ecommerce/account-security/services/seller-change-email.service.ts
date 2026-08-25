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

@Injectable()
export class SellerChangeEmailService {
    private readonly logger = new Logger(SellerChangeEmailService.name);
    private readonly WINDOW_MS = parseInt(process.env.MOBILE_CHANGE_WINDOW_MS || String(10 * 60 * 1000), 10);
    private readonly OTP_EXPIRES_IN_SECONDS = parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10);
    private readonly OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);

    constructor(
        private prisma: PrismaService,
        private sellerOtpService: SellerOtpService,
        private sellerEmailService: SellerEmailService,
        private sellerPasswordService: SellerPasswordService,
        private sellerEmailSenderService: SellerEmailSenderService,
    ) {}

    // Step 1 Option A — send OTP to current email
    async sendOtpToCurrentEmail(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerEmailService.sendAccountChangeEmailOtp(sellerId, 'EMAIL_CHANGE');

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
            resendCooldown: this.OTP_RESEND_COOLDOWN,
        };
    }

    // Step 1 Option B — send OTP to current mobile
    async sendOtpToMobile(sellerId: string, mobile: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        const result = await this.sellerOtpService.createMobileOtp(mobile, 'EMAIL_CHANGE', sellerId);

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
            resendCooldown: this.OTP_RESEND_COOLDOWN,
        };
    }

    // Step 2 Option A — verify current email OTP → opens window
    async verifyCurrentEmailOtp(sellerId: string, code: string) {
        await this.sellerEmailService.verifyAccountChangeEmailOtp(sellerId, code, 'EMAIL_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingEmailChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Email change authorized via current email for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new email address.', expiresAt };
    }

    // Step 2 Option B — verify mobile OTP → opens window
    async verifyMobileOtp(sellerId: string, mobile: string, code: string) {
        await this.sellerOtpService.verifyMobileOtp(mobile, code, 'EMAIL_CHANGE');

        const expiresAt = new Date(Date.now() + this.WINDOW_MS);
        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingEmailChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Email change authorized via mobile for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new email address.', expiresAt };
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
            data: { pendingEmailChangeExpiresAt: expiresAt },
        });

        this.logger.log(`Email change authorized via password for seller ${sellerId}`);
        return { message: 'Identity verified. You may now submit your new email address.', expiresAt };
    }

    // Step 3 — submit new email, send OTP to it
    async requestNewEmail(sellerId: string, newEmail: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        if (!seller.pendingEmailChangeExpiresAt || new Date() > seller.pendingEmailChangeExpiresAt) {
            throw new BadRequestException('Identity verification required or expired. Please start over.');
        }

        if (newEmail.toLowerCase() === seller.email.toLowerCase()) {
            throw new ConflictException('This is already your registered email address');
        }

        const existing = await this.prisma.sellerAccount.findFirst({
            where: { email: newEmail, NOT: { id: sellerId } },
        });
        if (existing) throw new ConflictException('Unable to register this email address');

        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: { pendingEmail: newEmail },
        });

        // Send OTP directly to the new email (not using sendAccountChangeEmailOtp which targets current email)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: newEmail,
                purpose: 'EMAIL_CHANGE',
                createdAt: { gte: new Date(Date.now() - this.OTP_RESEND_COOLDOWN * 1000) },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (recentOtp) {
            const remainingSeconds = Math.ceil(
                (this.OTP_RESEND_COOLDOWN * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
            );
            return {
                message: 'OTP has already been sent recently',
                expiresAt: recentOtp.expiresAt,
                resendCooldown: remainingSeconds,
            };
        }

        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + this.OTP_EXPIRES_IN_SECONDS * 1000);

        await this.prisma.sellerOtp.create({
            data: {
                identifier: newEmail,
                code,
                expiresAt,
                purpose: 'EMAIL_CHANGE',
                sellerId,
            },
        });

        try {
            await this.sellerEmailSenderService.sendOtpEmail(newEmail, code);
        } catch (e) {
            this.logger.error(`Failed to send OTP to new email ${newEmail}: ${e.message}`);
            console.log(`[FALLBACK] New email OTP for ${newEmail}: ${code} (expires at ${expiresAt})`);
        }

        return {
            message: 'OTP sent to your new email address',
            email: this.maskEmail(newEmail),
            expiresAt,
            resendCooldown: this.OTP_RESEND_COOLDOWN,
        };
    }

    // Step 4 — verify new email OTP and finalize
    async verifyNewEmail(sellerId: string, code: string) {
        const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
        if (!seller) throw new NotFoundException('Seller account not found');

        if (!seller.pendingEmail) {
            throw new BadRequestException('No pending email change request found');
        }

        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: seller.pendingEmail,
                code,
                purpose: 'EMAIL_CHANGE',
                verified: false,
                sellerId,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) throw new BadRequestException('The code you entered is incorrect');
        if (new Date() > otp.expiresAt) throw new BadRequestException('The code you entered has expired');

        await this.prisma.sellerOtp.update({ where: { id: otp.id }, data: { verified: true } });

        await this.prisma.sellerAccount.update({
            where: { id: sellerId },
            data: {
                email: seller.pendingEmail,
                emailVerified: true,
                pendingEmail: null,
                pendingEmailChangeExpiresAt: null,
            },
        });

        // Cleanup all EMAIL_CHANGE OTPs for this seller
        await this.prisma.sellerOtp.deleteMany({
            where: { sellerId, purpose: 'EMAIL_CHANGE' },
        });

        this.logger.log(`Email updated successfully for seller ${seller.partnerId}`);

        return { message: 'Email address updated successfully' };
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
