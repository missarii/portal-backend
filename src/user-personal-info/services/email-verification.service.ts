import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from './email.service';
import { OtpPurpose } from '@prisma/client';

/**
 * Service for email verification with OTP
 */
@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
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
    private emailService: EmailService,
  ) { }

  /**
   * Generates a random 6-digit OTP code
   */
  private generateOtpCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Send OTP to email address for verification
   * @param email - Email address to verify
   * @param userId - User ID who is adding the email
   * @param purpose - Purpose of the OTP (default: EMAIL_VERIFY)
   * @returns OTP code and expiry time
   */
  async sendEmailOtp(email: string, userId: string, purpose: OtpPurpose = 'EMAIL_VERIFY'): Promise<{ code?: string; expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    // Check if email is already registered by another user
    const existingUser = await this.prisma.user.findFirst({
      where: {
        email,
        NOT: { id: userId }, // Exclude current user
      },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this email');
    }

    // Check if there's a recent OTP request (cooldown period) for this purpose
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: email, // Using mobile field for email OTPs too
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
        mobile: email, // Using mobile field for email OTPs
        code,
        expiresAt,
        purpose,
        userId,
      },
    });

    // Send OTP via Email
    try {
      const emailSuccess = await this.emailService.sendOtpEmail(email, code);

      if (emailSuccess) {
        this.logger.log(`Email OTP sent successfully to ${email} for ${purpose}`);
      } else {
        this.logger.error(`Failed to send email OTP to ${email}`);
        console.log(`[FALLBACK] Email OTP for ${email} (${purpose}): ${code} (expires at ${expiresAt})`);
      }
    } catch (error) {
      this.logger.error(`Email sending error for ${email}:`, error.message);
      console.log(`[ERROR FALLBACK] Email OTP for ${email} (${purpose}): ${code} (expires at ${expiresAt})`);
    }

    return { code, expiresAt };
  }

  /**
   * Verify email OTP and add email to user profile
   * @param email - Email address to verify
   * @param code - 6-digit OTP code
   * @param userId - User ID
   * @param purpose - Purpose of the OTP (default: EMAIL_VERIFY)
   * @returns Success status
   */
  async verifyEmailOtp(email: string, code: string, userId: string, purpose: OtpPurpose = 'EMAIL_VERIFY'): Promise<boolean> {
    // Find the OTP with matching purpose
    const otp = await this.prisma.otp.findFirst({
      where: {
        mobile: email, // Using mobile field for email OTPs
        code,
        purpose,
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

    // Check if email is still available (double-check)
    const existingUser = await this.prisma.user.findFirst({
      where: {
        email,
        NOT: { id: userId },
      },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this email');
    }

    // Mark OTP as verified
    await this.prisma.otp.update({
      where: { id: otp.id },
      data: { verified: true },
    });

    // Update user with email
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        email,
        emailVerified: true,
      },
    });

    // Clean up OTPs for this email and purpose
    await this.prisma.otp.deleteMany({
      where: { mobile: email, purpose },
    });

    this.logger.log(`Email ${email} successfully verified for user ${userId} (${purpose})`);
    return true;
  }

  /**
   * Resend email OTP
   * @param email - Email address
   * @param userId - User ID
   * @param purpose - Purpose of the OTP
   * @returns OTP details
   */
  async resendEmailOtp(email: string, userId: string, purpose: OtpPurpose = 'EMAIL_VERIFY') {
    return this.sendEmailOtp(email, userId, purpose);
  }
}
