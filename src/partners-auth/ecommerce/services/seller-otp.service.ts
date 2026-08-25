import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { SellerSmsService } from './seller-sms.service';
import { SellerOtpPurpose } from '@prisma/client';

/**
 * Service for Seller OTP generation, verification, and management
 * Uses separate SellerOtp table for partner authentication
 */
@Injectable()
export class SellerOtpService {
    private readonly logger = new Logger(SellerOtpService.name);
    private readonly OTP_LENGTH = 6;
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
        private sellerSmsService: SellerSmsService,
    ) { }

    /**
     * Generates a random 6-digit OTP code
     */
    private generateOtpCode(): string {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    /**
     * Creates and stores a new OTP for a mobile number (seller)
     * @param mobile - Sri Lankan mobile number (9 digits starting with 7)
     * @param purpose - Purpose of OTP (SIGNUP, LOGIN, etc.)
     * @param sellerId - Optional seller ID if already registered
     * @returns OTP code and expiry time
     */
    async createMobileOtp(
        mobile: string,
        purpose: SellerOtpPurpose = 'SIGNUP',
        sellerId?: string,
    ): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
        // Check if there's a recent OTP request (cooldown period)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: mobile,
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
                identifier: mobile,
                code,
                expiresAt,
                purpose,
                sellerId,
            },
        });

        // Send OTP via SMS
        try {
            const smsSuccess = await this.sellerSmsService.sendOtp(mobile, code);

            if (smsSuccess) {
                this.logger.log(`Seller OTP sent successfully to ${mobile}`);
            } else {
                this.logger.error(`Failed to send Seller OTP SMS to ${mobile}`);
                console.log(`[FALLBACK] Seller OTP for ${mobile}: ${code} (expires at ${expiresAt})`);
            }
        } catch (error) {
            this.logger.error(`SMS sending error for seller ${mobile}:`, error.message);
            console.log(`[ERROR FALLBACK] Seller OTP for ${mobile}: ${code} (expires at ${expiresAt})`);
        }

        return { code, expiresAt };
    }

    /**
     * Verifies an OTP code for a mobile number (seller)
     * @param mobile - Mobile number
     * @param code - 6-digit OTP code
     * @param purpose - Purpose of OTP
     * @returns true if valid, throws error otherwise
     */
    async verifyMobileOtp(
        mobile: string,
        code: string,
        purpose: SellerOtpPurpose = 'SIGNUP',
    ): Promise<boolean> {
        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: mobile,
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

        // Mark OTP as verified
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        return true;
    }

    /**
     * Checks if a mobile number has a verified OTP for a purpose
     */
    async hasVerifiedMobileOtp(mobile: string, purpose: SellerOtpPurpose = 'SIGNUP'): Promise<boolean> {
        const verifiedOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier: mobile,
                purpose,
                verified: true,
            },
            orderBy: { createdAt: 'desc' },
        });

        return !!verifiedOtp;
    }

    /**
     * Cleans up old OTPs for an identifier after successful action
     */
    async cleanupOtps(identifier: string, purpose?: SellerOtpPurpose): Promise<void> {
        const where: any = { identifier };
        if (purpose) {
            where.purpose = purpose;
        }
        await this.prisma.sellerOtp.deleteMany({ where });
    }
}
