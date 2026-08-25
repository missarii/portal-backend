import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SmsService } from './sms.service';
import { OtpPurpose } from '@prisma/client';

/**
 * Service for OTP generation, verification, and management
 */
@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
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
    private smsService: SmsService,
  ) { }

  /**
   * Generates a random 6-digit OTP code
   */
  private generateOtpCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Creates and stores a new OTP for a mobile number
   * @param mobile - Sri Lankan mobile number (9 digits starting with 7)
   * @param purpose - Purpose of the OTP (SIGNUP, LOGIN, PASSWORD_RESET, etc.)
   * @returns OTP code and expiry time
   */
  async createOtp(mobile: string, purpose: OtpPurpose = 'SIGNUP'): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    // Check if there's a recent OTP request (cooldown period) for this purpose
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile,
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

    // Save OTP to database with purpose
    await this.prisma.otp.create({
      data: {
        mobile,
        code,
        expiresAt,
        purpose,
      },
    });

    // Send OTP via SMS
    try {
      const smsSuccess = await this.smsService.sendOtp(mobile, code);

      if (smsSuccess) {
        this.logger.log(`OTP sent successfully to ${mobile} for ${purpose}`);
      } else {
        this.logger.error(`Failed to send OTP SMS to ${mobile}`);
        // In production, you might want to throw an error here
        // For now, we'll continue and log the OTP for development
        console.log(`[FALLBACK] OTP for ${mobile} (${purpose}): ${code} (expires at ${expiresAt})`);
      }
    } catch (error) {
      this.logger.error(`SMS sending error for ${mobile}:`, error.message);
      // Fallback: log OTP to console for development
      console.log(`[ERROR FALLBACK] OTP for ${mobile} (${purpose}): ${code} (expires at ${expiresAt})`);
    }

    return { code, expiresAt };
  }

  /**
   * Verifies an OTP code for a mobile number
   * @param mobile - Mobile number
   * @param code - 6-digit OTP code
   * @param purpose - Purpose of the OTP to verify
   * @returns true if valid, throws error otherwise
   */
  async verifyOtp(mobile: string, code: string, purpose: OtpPurpose = 'SIGNUP'): Promise<boolean> {
    const otp = await this.prisma.otp.findFirst({
      where: {
        mobile,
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
    await this.prisma.otp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    return true;
  }

  /**
   * Checks if a mobile number has a verified OTP for a specific purpose
   * @param mobile - Mobile number
   * @param purpose - Purpose of the OTP
   */
  async hasVerifiedOtp(mobile: string, purpose: OtpPurpose = 'SIGNUP'): Promise<boolean> {
    const verifiedOtp = await this.prisma.otp.findFirst({
      where: {
        mobile,
        purpose,
        verified: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return !!verifiedOtp;
  }

  /**
   * Cleans up old OTPs for a mobile number (optionally by purpose)
   * @param mobile - Mobile number
   * @param purpose - Optional: specific purpose to clean up
   */
  async cleanupOtps(mobile: string, purpose?: OtpPurpose): Promise<void> {
    const where: any = { mobile };
    if (purpose) {
      where.purpose = purpose;
    }
    await this.prisma.otp.deleteMany({ where });
  }
}
