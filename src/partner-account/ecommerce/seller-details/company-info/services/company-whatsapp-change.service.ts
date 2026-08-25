import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { SellerOtpService } from '../../../../../partners-auth/ecommerce/services/seller-otp.service';
import { SellerEmailService } from '../../../../../partners-auth/ecommerce/services/seller-email.service';

/**
 * Service for handling Company (Business) WhatsApp number change with dual verification (mobile + email)
 * Flow:
 * 1. Request mobile verification -> sends OTP to registered mobile
 * 2. Verify mobile OTP
 * 3. Request email verification -> sends OTP to registered email
 * 4. Verify email OTP -> grants authorization window (10 minutes)
 * 5. Request new WhatsApp -> sends OTP to new WhatsApp number
 * 6. Verify new WhatsApp OTP -> completes the change
 */
@Injectable()
export class CompanyWhatsappChangeService {
  private readonly logger = new Logger(CompanyWhatsappChangeService.name);
  private readonly AUTHORIZATION_WINDOW_MINUTES = 30;

  constructor(
    private prisma: PrismaService,
    private sellerOtpService: SellerOtpService,
    private sellerEmailService: SellerEmailService,
  ) { }

  /**
   * Step 1: Send mobile OTP for WhatsApp change authorization
   */
  async sendMobileVerificationOtp(
    sellerId: string,
  ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { mobile: true, mobileVerified: true },
    });

    if (!seller) {
      throw new NotFoundException('Seller account not found');
    }

    if (!seller.mobileVerified) {
      throw new BadRequestException('Your mobile number must be verified first');
    }

    const result = await this.sellerOtpService.createMobileOtp(
      seller.mobile,
      'WHATSAPP_CHANGE',
    );

    return {
      expiresAt: result.expiresAt,
      alreadySent: result.alreadySent,
      remainingSeconds: result.remainingSeconds,
    };
  }

  /**
   * Step 2: Verify mobile OTP and grant authorization window
   */
  async verifyMobileOtp(
    sellerId: string,
    code: string,
  ): Promise<{ expiresAt: Date }> {
    return await this.verifyOtpAndGrantAuthorization(sellerId, code, 'mobile');
  }

  /**
   * Step 3: Send email OTP for WhatsApp change authorization (alternative to mobile)
   */
  async sendEmailVerificationOtp(
    sellerId: string,
  ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { email: true, emailVerified: true },
    });

    if (!seller) {
      throw new NotFoundException('Seller account not found');
    }

    if (!seller.emailVerified) {
      throw new BadRequestException('Your email must be verified first');
    }

    const result = await this.sellerEmailService.sendAccountChangeEmailOtp(
      sellerId,
      'WHATSAPP_CHANGE',
    );

    return {
      expiresAt: result.expiresAt,
      alreadySent: result.alreadySent,
      remainingSeconds: result.remainingSeconds,
    };
  }

  /**
   * Step 4: Verify email OTP and grant authorization window
   */
  async verifyEmailOtp(
    sellerId: string,
    code: string,
  ): Promise<{ expiresAt: Date }> {
    return await this.verifyOtpAndGrantAuthorization(sellerId, code, 'email');
  }

  /**
   * Verify mobile OR email OTP and grant authorization window for new WhatsApp
   * Works for either mobile OTP (step 2) or email OTP (step 4)
   */
  private async verifyOtpAndGrantAuthorization(
    sellerId: string,
    code: string,
    verificationType: 'mobile' | 'email',
  ): Promise<{ expiresAt: Date }> {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { mobile: true, email: true },
    });

    if (!seller) {
      throw new NotFoundException('Seller account not found');
    }

    // Verify OTP based on type
    if (verificationType === 'mobile') {
      await this.sellerOtpService.verifyMobileOtp(seller.mobile, code, 'WHATSAPP_CHANGE');
    } else {
      await this.sellerEmailService.verifyAccountChangeEmailOtp(
        sellerId,
        code,
        'WHATSAPP_CHANGE',
      );
    }

    // Grant authorization window (10 minutes to provide new WhatsApp)
    const authorizationExpiresAt = new Date(
      Date.now() + this.AUTHORIZATION_WINDOW_MINUTES * 60 * 1000,
    );

    await this.prisma.businessDetails.updateMany({
      where: { sellerId },
      data: {
        pendingBusinessWhatsappChangeExpiresAt: authorizationExpiresAt,
      },
    });

    // Cleanup old OTPs
    await this.sellerOtpService.cleanupOtps(seller.mobile, 'WHATSAPP_CHANGE');
    await this.sellerEmailService.cleanupOtps(seller.email, 'WHATSAPP_CHANGE');

    return { expiresAt: authorizationExpiresAt };
  }

  /**
   * Step 5: Request new WhatsApp number (must be within authorization window)
   */
  async requestNewWhatsapp(
    sellerId: string,
    newWhatsapp: string,
  ): Promise<{ expiresAt: Date; alreadySent?: boolean; remainingSeconds?: number }> {
    const businessDetails = await this.prisma.businessDetails.findUnique({
      where: { sellerId },
      select: {
        businessWhatsappNumber: true,
        pendingBusinessWhatsappChangeExpiresAt: true,
        pendingBusinessTypeReviewStatus: true,
        pendingBusinessTypeAutoRevertAt: true,
      },
    });

    if (!businessDetails) {
      throw new NotFoundException('Business details not found');
    }

    // Block if a business type change is under review or within 48h rejection window
    if (businessDetails.pendingBusinessTypeReviewStatus === 'PENDING') {
      throw new BadRequestException(
        'Cannot change WhatsApp number while a business type change is pending admin review',
      );
    }
    if (
      businessDetails.pendingBusinessTypeReviewStatus === 'REJECTED' &&
      businessDetails.pendingBusinessTypeAutoRevertAt &&
      new Date() < businessDetails.pendingBusinessTypeAutoRevertAt
    ) {
      throw new BadRequestException(
        'Cannot change WhatsApp number during the business type change rejection window',
      );
    }

    if (
      !businessDetails.pendingBusinessWhatsappChangeExpiresAt ||
      new Date() > businessDetails.pendingBusinessWhatsappChangeExpiresAt
    ) {
      throw new BadRequestException(
        'The process timed out. Please try again.',
      );
    }

    if (businessDetails.businessWhatsappNumber === newWhatsapp) {
      throw new ConflictException('This is your current WhatsApp number');
    }

    const existingCompany = await this.prisma.businessDetails.findFirst({
      where: { businessWhatsappNumber: newWhatsapp, sellerId: { not: sellerId } },
    });
    if (existingCompany) throw new ConflictException('Unable to register this number');

    const existingBuyer = await this.prisma.user.findFirst({
      where: { whatsappNumber: newWhatsapp },
    });
    if (existingBuyer) throw new ConflictException('Unable to register this number');

    const existingSeller = await this.prisma.businessDetails.findFirst({
      where: { sellerWhatsappNumber: newWhatsapp },
    });
    if (existingSeller) throw new ConflictException('Unable to register this number');

    // Send OTP to new WhatsApp
    const result = await this.sellerOtpService.createMobileOtp(newWhatsapp, 'WHATSAPP_VERIFY');

    // Store pending WhatsApp
    await this.prisma.businessDetails.updateMany({
      where: { sellerId },
      data: { pendingBusinessWhatsapp: newWhatsapp },
    });

    return {
      expiresAt: result.expiresAt,
      alreadySent: result.alreadySent,
      remainingSeconds: result.remainingSeconds,
    };
  }

  /**
   * Step 6: Verify new WhatsApp OTP and complete the change
   */
  async verifyNewWhatsappOtp(
    sellerId: string,
    code: string,
  ): Promise<{ success: boolean; newWhatsapp: string }> {
    // Check authorization window
    const businessDetails = await this.prisma.businessDetails.findUnique({
      where: { sellerId },
      select: {
        pendingBusinessWhatsapp: true,
        pendingBusinessWhatsappChangeExpiresAt: true,
      },
    });

    if (!businessDetails) {
      throw new NotFoundException('Business details not found');
    }

    if (
      !businessDetails.pendingBusinessWhatsappChangeExpiresAt ||
      new Date() > businessDetails.pendingBusinessWhatsappChangeExpiresAt
    ) {
      throw new BadRequestException(
        'The process timed out. Please try again.',
      );
    }

    if (!businessDetails.pendingBusinessWhatsapp) {
      throw new BadRequestException('No pending WhatsApp change request found');
    }

    const newWhatsapp = businessDetails.pendingBusinessWhatsapp;

    // Double-check WhatsApp is still available
    const existingCompany = await this.prisma.businessDetails.findFirst({
      where: {
        businessWhatsappNumber: newWhatsapp,
        sellerId: { not: sellerId },
      },
    });

    if (existingCompany) {
      throw new ConflictException('This WhatsApp number is no longer available');
    }

    const existingBuyer = await this.prisma.user.findFirst({
      where: { whatsappNumber: newWhatsapp },
    });

    if (existingBuyer) {
      throw new ConflictException('This WhatsApp number is no longer available');
    }

    const existingSeller = await this.prisma.businessDetails.findFirst({
      where: {
        sellerWhatsappNumber: newWhatsapp,
      },
    });

    if (existingSeller) {
      throw new ConflictException('This WhatsApp number is no longer available');
    }

    // Verify OTP
    await this.sellerOtpService.verifyMobileOtp(newWhatsapp, code, 'WHATSAPP_VERIFY');

    // Complete the change
    await this.prisma.businessDetails.updateMany({
      where: { sellerId },
      data: {
        businessWhatsappNumber: newWhatsapp,
        businessWhatsappVerified: true,
        pendingBusinessWhatsapp: null,
        pendingBusinessWhatsappChangeExpiresAt: null,
      },
    });

    // Cleanup OTPs
    await this.sellerOtpService.cleanupOtps(newWhatsapp, 'WHATSAPP_VERIFY');

    this.logger.log(`Company ${sellerId} successfully changed WhatsApp to ${newWhatsapp}`);

    return { success: true, newWhatsapp };
  }

  /**
   * Cancel pending WhatsApp change
   */
  async cancelWhatsappChange(sellerId: string): Promise<{ success: boolean }> {
    await this.prisma.businessDetails.updateMany({
      where: { sellerId },
      data: {
        pendingBusinessWhatsapp: null,
        pendingBusinessWhatsappChangeExpiresAt: null,
      },
    });

    return { success: true };
  }
}
