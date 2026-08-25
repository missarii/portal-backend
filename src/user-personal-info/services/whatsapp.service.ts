import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SmsService } from '../../auth/services/sms.service';

/**
 * Service for WhatsApp number management with OTP verification
 */
@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);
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
   * @param whatsappNumber - 9-digit WhatsApp number (starting with 7)
   * @param userId - User ID who is adding the WhatsApp number
   * @returns OTP code and expiry time
   */
  async sendWhatsappOtp(whatsappNumber: string, userId: string): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    // Check if WhatsApp number is already registered by another user
    const existingUser = await this.prisma.user.findFirst({
      where: {
        whatsappNumber,
        NOT: { id: userId }, // Exclude current user
      },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this number');
    }

    // Check if there's a recent OTP request (cooldown period)
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: whatsappNumber, // Using mobile field for WhatsApp OTPs too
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
      return {
        expiresAt: recentOtp.expiresAt,
        alreadySent: true,
        remainingSeconds,
      };
    }

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRES_IN_SECONDS * 1000);

    // Save OTP to database
    await this.prisma.otp.create({
      data: {
        mobile: whatsappNumber, // Using mobile field for WhatsApp OTPs
        code,
        expiresAt,
        userId,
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
   * Verify WhatsApp OTP and add WhatsApp number to user profile
   * @param whatsappNumber - WhatsApp number to verify
   * @param code - 6-digit OTP code
   * @param userId - User ID
   * @returns Success status
   */
  async verifyWhatsappOtp(whatsappNumber: string, code: string, userId: string): Promise<boolean> {
    // Find the OTP
    const otp = await this.prisma.otp.findFirst({
      where: {
        mobile: whatsappNumber, // Using mobile field for WhatsApp OTPs
        code,
        verified: false,
        userId,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) {
      throw new BadRequestException('Invalid OTP code');
    }

    if (new Date() > otp.expiresAt) {
      throw new BadRequestException('The code you entered has expired');
    }

    // Check if WhatsApp number is still available (double-check)
    const existingUser = await this.prisma.user.findFirst({
      where: {
        whatsappNumber,
        NOT: { id: userId },
      },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this number');
    }

    // Mark OTP as verified
    await this.prisma.otp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    // Update user with WhatsApp number
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        whatsappNumber,
        whatsappVerified: true,
      },
    });

    // Clean up OTPs for this WhatsApp number
    await this.prisma.otp.deleteMany({
      where: { mobile: whatsappNumber },
    });

    this.logger.log(`WhatsApp number ${whatsappNumber} successfully added to user ${userId}`);
    return true;
  }

  /**
   * Resend WhatsApp OTP
   * @param whatsappNumber - WhatsApp number
   * @param userId - User ID
   * @returns OTP details
   */
  async resendWhatsappOtp(whatsappNumber: string, userId: string) {
    return this.sendWhatsappOtp(whatsappNumber, userId);
  }
}