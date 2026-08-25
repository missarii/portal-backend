import { Injectable, Logger, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { SmsService } from '../../../../auth/services/sms.service';
import { SellerOtpPurpose } from '@prisma/client';

/**
 * WhatsApp Verification Service for Sellers
 * Handles seller and business WhatsApp number verification with OTP
 */
@Injectable()
export class SellerWhatsappVerificationService {
    private readonly logger = new Logger(SellerWhatsappVerificationService.name);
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
        private smsService: SmsService,
    ) { }

    /**
     * Generates a random 6-digit OTP code
     */
    private generateOtpCode(): string {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    /**
     * Send OTP to WhatsApp number for verification
     */
    async sendWhatsappOtp(
        whatsappNumber: string,
        sellerId: string
    ): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        // Check if WhatsApp number is already used by another seller
        const existingSellerWhatsapp = await this.prisma.businessDetails.findFirst({
            where: {
                OR: [
                    { sellerWhatsappNumber: whatsappNumber },
                    { businessWhatsappNumber: whatsappNumber },
                ],
                NOT: { sellerId },
            },
        });

        if (existingSellerWhatsapp) {
            throw new ConflictException('Unable to register this WhatsApp number');
        }

        // Check if WhatsApp number is used by a buyer (user)
        const existingUser = await this.prisma.user.findFirst({
            where: { whatsappNumber },
        });

        if (existingUser) {
            throw new ConflictException('Unable to register this WhatsApp number');
        }

        // Check for recent OTP request (cooldown period)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: whatsappNumber,
                purpose: SellerOtpPurpose.WHATSAPP_VERIFY,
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
                identifier: whatsappNumber,
                code,
                expiresAt,
                purpose: SellerOtpPurpose.WHATSAPP_VERIFY,
                sellerId,
            },
        });

        // Send OTP via SMS
        try {
            const smsSuccess = await this.smsService.sendOtp(whatsappNumber, code);

            if (smsSuccess) {
                this.logger.log(`WhatsApp OTP sent successfully to ${whatsappNumber}`);
            } else {
                this.logger.error(`Failed to send WhatsApp OTP SMS to ${whatsappNumber}`);
                console.log(`[FALLBACK] WhatsApp OTP for ${whatsappNumber}: ${code} (expires at ${expiresAt})`);
            }
        } catch (error) {
            this.logger.error(`WhatsApp SMS sending error for ${whatsappNumber}:`, error.message);
            console.log(`[ERROR FALLBACK] WhatsApp OTP for ${whatsappNumber}: ${code} (expires at ${expiresAt})`);
        }

        return { code, expiresAt };
    }

    /**
     * Verify WhatsApp OTP
     */
    async verifyWhatsappOtp(
        whatsappNumber: string,
        code: string,
        sellerId: string
    ): Promise<boolean> {
        // Find the OTP
        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: whatsappNumber,
                code,
                verified: false,
                purpose: SellerOtpPurpose.WHATSAPP_VERIFY,
                sellerId,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            throw new BadRequestException('Invalid OTP code');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code you entered has expired');
        }

        // Double-check WhatsApp number availability
        const existingSellerWhatsapp = await this.prisma.businessDetails.findFirst({
            where: {
                OR: [
                    { sellerWhatsappNumber: whatsappNumber },
                    { businessWhatsappNumber: whatsappNumber },
                ],
                NOT: { sellerId },
            },
        });

        if (existingSellerWhatsapp) {
            throw new ConflictException('Unable to register this WhatsApp number');
        }

        const existingUser = await this.prisma.user.findFirst({
            where: { whatsappNumber },
        });

        if (existingUser) {
            throw new ConflictException('Unable to register this WhatsApp number');
        }

        // Mark OTP as verified
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        this.logger.log(`WhatsApp number ${whatsappNumber} verified for seller ${sellerId}`);
        return true;
    }

    /**
     * Resend WhatsApp OTP
     */
    async resendWhatsappOtp(whatsappNumber: string, sellerId: string) {
        return this.sendWhatsappOtp(whatsappNumber, sellerId);
    }

    /**
     * Check if WhatsApp number is verified
     */
    async isWhatsappVerified(whatsappNumber: string, sellerId: string): Promise<boolean> {
        const verifiedOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: whatsappNumber,
                verified: true,
                purpose: SellerOtpPurpose.WHATSAPP_VERIFY,
                sellerId,
            },
        });

        return !!verifiedOtp;
    }
}
