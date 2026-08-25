import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { SellerEmailSenderService } from './seller-email-sender.service';
import { SellerOtpPurpose } from '@prisma/client';

/**
 * Service for Seller Email OTP verification
 * Uses SellerOtp table for partner email verification
 */
@Injectable()
export class SellerEmailService {
    private readonly logger = new Logger(SellerEmailService.name);
    private readonly OTP_EXPIRES_IN_SECONDS = parseInt(
        process.env.OTP_EXPIRES_IN_SECONDS || '300',
        10,
    ); // 5 minutes
    private readonly OTP_RESEND_COOLDOWN = parseInt(
        process.env.OTP_RESEND_COOLDOWN || '60',
        10,
    ); // 60 seconds

    constructor(
        private prisma: PrismaService,
        private sellerEmailSenderService: SellerEmailSenderService,
    ) { }

    /**
     * Generates a random 6-digit OTP code
     */
    private generateOtpCode(): string {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    /**
     * Send OTP to email address for seller verification
     * @param email - Email address to verify
     * @param mobile - Mobile number for tracking
     * @param purpose - Purpose of OTP
     * @returns OTP code and expiry time
     */
    async sendEmailOtp(
        email: string,
        mobile: string,
        purpose: SellerOtpPurpose = 'SIGNUP',
    ): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        // Check if email is already registered by another seller
        const existingSeller = await this.prisma.sellerAccount.findUnique({
            where: { email },
        });

        if (existingSeller) {
            throw new ConflictException('Unable to register this email');
        }

        // Check if there's a recent OTP request (cooldown period)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: email,
                purpose,
                createdAt: {
                    gte: new Date(Date.now() - this.OTP_RESEND_COOLDOWN * 1000),
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (recentOtp) {
            const remainingSeconds = Math.ceil(
                (this.OTP_RESEND_COOLDOWN * 1000 -
                    (Date.now() - recentOtp.createdAt.getTime())) /
                1000,
            );

            // Do not throw here so client can proceed to OTP entry screen.
            // Return information about the existing OTP (without revealing the code).
            return {
                expiresAt: recentOtp.expiresAt,
                alreadySent: true,
                remainingSeconds,
            };
        }

        const code = this.generateOtpCode();
        const expiresAt = new Date(Date.now() + this.OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to database
        await this.prisma.sellerOtp.create({
            data: {
                identifier: email,
                code,
                expiresAt,
                purpose,
            },
        });

        // Send OTP via Email
        try {
            const emailSuccess = await this.sellerEmailSenderService.sendOtpEmail(email, code);

            if (emailSuccess) {
                this.logger.log(`Seller Email OTP sent successfully to ${email}`);
            } else {
                this.logger.error(`Failed to send Seller Email OTP to ${email}`);
                console.log(`[FALLBACK] Seller Email OTP for ${email}: ${code} (expires at ${expiresAt})`);
            }
        } catch (error) {
            this.logger.error(`Email sending error for seller ${email}:`, error.message);
            console.log(`[ERROR FALLBACK] Seller Email OTP for ${email}: ${code} (expires at ${expiresAt})`);
        }

        return { code, expiresAt };
    }

    /**
     * Verify email OTP for seller
     * @param email - Email address
     * @param code - 6-digit OTP code
     * @param purpose - Purpose of OTP
     * @returns true if valid
     */
    async verifyEmailOtp(
        email: string,
        code: string,
        purpose: SellerOtpPurpose = 'SIGNUP',
    ): Promise<boolean> {
        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: email,
                code,
                purpose,
                verified: false,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            throw new BadRequestException('The code you entered is incorrect');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code you entered has expired');
        }

        // Double-check email is still available
        const existingSeller = await this.prisma.sellerAccount.findUnique({
            where: { email },
        });

        if (existingSeller) {
            throw new ConflictException('Unable to register this email');
        }

        // Mark OTP as verified
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        return true;
    }

    /**
     * Check if email has a verified OTP
     */
    async hasVerifiedEmailOtp(email: string, purpose: SellerOtpPurpose = 'SIGNUP'): Promise<boolean> {
        const verifiedOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: email,
                purpose,
                verified: true,
            },
            orderBy: { createdAt: 'desc' },
        });

        return !!verifiedOtp;
    }

    /**
     * Cleanup OTPs for an email
     */
    async cleanupOtps(email: string, purpose?: SellerOtpPurpose): Promise<void> {
        const where: any = { identifier: email };
        if (purpose) {
            where.purpose = purpose;
        }
        await this.prisma.sellerOtp.deleteMany({ where });
    }

    /**
     * Send OTP to registered seller's email for account changes (e.g., WhatsApp change)
     * @param sellerId - Seller account ID
     * @param purpose - Purpose of OTP (WHATSAPP_CHANGE, EMAIL_CHANGE, etc.)
     * @returns OTP code and expiry time
     */
    async sendAccountChangeEmailOtp(
        sellerId: string,
        purpose: SellerOtpPurpose,
    ): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        // Get seller's email
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { email: true },
        });

        if (!seller) {
            throw new BadRequestException('Seller account not found');
        }

        const email = seller.email;

        // Check if there's a recent OTP request (cooldown period)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: email,
                purpose,
                createdAt: {
                    gte: new Date(Date.now() - this.OTP_RESEND_COOLDOWN * 1000),
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (recentOtp) {
            const remainingSeconds = Math.ceil(
                (this.OTP_RESEND_COOLDOWN * 1000 -
                    (Date.now() - recentOtp.createdAt.getTime())) /
                1000,
            );

            return {
                expiresAt: recentOtp.expiresAt,
                alreadySent: true,
                remainingSeconds,
            };
        }

        const code = this.generateOtpCode();
        const expiresAt = new Date(Date.now() + this.OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to database
        await this.prisma.sellerOtp.create({
            data: {
                identifier: email,
                code,
                expiresAt,
                purpose,
                sellerId,
            },
        });

        // Send OTP via Email
        try {
            const emailSuccess = await this.sellerEmailSenderService.sendOtpEmail(email, code);

            if (emailSuccess) {
                this.logger.log(`Seller Account Change Email OTP sent successfully to ${email}`);
            } else {
                this.logger.error(`Failed to send Seller Account Change Email OTP to ${email}`);
                console.log(`[FALLBACK] Seller Account Change Email OTP for ${email}: ${code} (expires at ${expiresAt})`);
            }
        } catch (error) {
            this.logger.error(`Email sending error for seller ${email}:`, error.message);
            console.log(`[ERROR FALLBACK] Seller Account Change Email OTP for ${email}: ${code} (expires at ${expiresAt})`);
        }

        return { code, expiresAt };
    }

    /**
     * Verify email OTP for seller account changes
     * @param sellerId - Seller account ID
     * @param code - 6-digit OTP code
     * @param purpose - Purpose of OTP
     * @returns true if valid
     */
    async verifyAccountChangeEmailOtp(
        sellerId: string,
        code: string,
        purpose: SellerOtpPurpose,
    ): Promise<boolean> {
        // Get seller's email
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { email: true },
        });

        if (!seller) {
            throw new BadRequestException('Seller account not found');
        }

        const email = seller.email;

        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: email,
                code,
                purpose,
                verified: false,
                sellerId,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            throw new BadRequestException('The code you entered is incorrect');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code you entered has expired');
        }

        // Mark OTP as verified
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        return true;
    }
}
