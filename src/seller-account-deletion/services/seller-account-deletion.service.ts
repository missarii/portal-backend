import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { SellerOtpService } from '../../partners-auth/ecommerce/services/seller-otp.service';
import { SellerEmailService } from '../../partners-auth/ecommerce/services/seller-email.service';
import { SellerEligibilityService } from './seller-eligibility.service';
import { SellerAnonymizationService } from './seller-anonymization.service';
import { DeletionAuditService } from '../../account-deletion/services/deletion-audit.service';
import { VerifySellerOtpDto } from '../dto/verify-seller-otp.dto';
import { ConfirmSellerDeletionDto } from '../dto/confirm-seller-deletion.dto';
import { hashIdentifier } from '../../common/helpers/identifier-hash.helper';

@Injectable()
export class SellerAccountDeletionService {
  private readonly logger = new Logger(SellerAccountDeletionService.name);
  private readonly RECOVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
  private readonly OTP_VERIFIED_WINDOW_MS = 10 * 60 * 1000; // 10 minutes to complete confirm step

  constructor(
    private prisma: PrismaService,
    private sellerOtpService: SellerOtpService,
    private sellerEmailService: SellerEmailService,
    private eligibilityService: SellerEligibilityService,
    private anonymizationService: SellerAnonymizationService,
    private auditService: DeletionAuditService,
    @InjectQueue('seller-account-deletion') private deletionQueue: Queue,
  ) {}

  async getStatus(sellerId: string) {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { status: true, scheduledDeletionAt: true, pendingDeletionAt: true, isAnonymized: true },
    });
    if (!seller) throw new NotFoundException('Seller account not found');

    const request = await this.prisma.sellerDeletionRequest.findFirst({
      where: { sellerId },
      orderBy: { initiatedAt: 'desc' },
    });

    return {
      status: seller.status,
      scheduledDeletionAt: seller.scheduledDeletionAt,
      pendingDeletionAt: seller.pendingDeletionAt,
      currentRequest: request
        ? { id: request.id, status: request.status, initiatedAt: request.initiatedAt }
        : null,
    };
  }

  // ─── Send OTP ──────────────────────────────────────────────────────────────

  async sendMobileOtp(sellerId: string) {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');
    this.assertDeletable(seller);

    await this.cancelPendingVerifications(sellerId);
    await this.prisma.sellerDeletionRequest.create({
      data: { sellerId, verificationMethod: 'MOBILE_OTP', otpIdentifier: seller.mobile, status: 'PENDING_VERIFICATION' },
    });

    const result = await this.sellerOtpService.createMobileOtp(seller.mobile, 'ACCOUNT_DELETION', sellerId);
    await this.auditService.log('SELLER', sellerId, 'OTP_SENT', undefined, { method: 'MOBILE_OTP' });

    return {
      message: result.alreadySent ? 'OTP already sent recently' : 'Verification code sent to your mobile number',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  async sendEmailOtp(sellerId: string) {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');
    this.assertDeletable(seller);

    await this.cancelPendingVerifications(sellerId);
    await this.prisma.sellerDeletionRequest.create({
      data: { sellerId, verificationMethod: 'EMAIL_OTP', otpIdentifier: seller.email, status: 'PENDING_VERIFICATION' },
    });

    const result = await this.sellerEmailService.sendAccountChangeEmailOtp(sellerId, 'ACCOUNT_DELETION');
    await this.auditService.log('SELLER', sellerId, 'OTP_SENT', undefined, { method: 'EMAIL_OTP' });

    return {
      message: result.alreadySent ? 'OTP already sent recently' : 'Verification code sent to your email address',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  // ─── Resend OTP ────────────────────────────────────────────────────────────

  async resendMobileOtp(sellerId: string) {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');

    await this.findPendingRequest(sellerId, 'MOBILE_OTP');
    const result = await this.sellerOtpService.createMobileOtp(seller.mobile, 'ACCOUNT_DELETION', sellerId);

    return {
      message: result.alreadySent ? 'Please wait before requesting another code' : 'Verification code resent to your mobile number',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  async resendEmailOtp(sellerId: string) {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');

    await this.findPendingRequest(sellerId, 'EMAIL_OTP');
    const result = await this.sellerEmailService.sendAccountChangeEmailOtp(sellerId, 'ACCOUNT_DELETION');

    return {
      message: result.alreadySent ? 'Please wait before requesting another code' : 'Verification code resent to your email address',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  // ─── Verify OTP ────────────────────────────────────────────────────────────

  async verifyMobileOtp(sellerId: string, dto: VerifySellerOtpDto) {
    return this.verifyOtp(sellerId, dto.code, 'MOBILE_OTP');
  }

  async verifyEmailOtp(sellerId: string, dto: VerifySellerOtpDto) {
    return this.verifyOtp(sellerId, dto.code, 'EMAIL_OTP');
  }

  private async verifyOtp(sellerId: string, otp: string, method: 'MOBILE_OTP' | 'EMAIL_OTP') {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');
    if (seller.status !== 'ACTIVE') throw new BadRequestException('No active deletion request found');

    const request = await this.findPendingRequest(sellerId, method);

    try {
      if (method === 'MOBILE_OTP') {
        await this.sellerOtpService.verifyMobileOtp(request.otpIdentifier, otp, 'ACCOUNT_DELETION');
      } else {
        await this.sellerEmailService.verifyAccountChangeEmailOtp(sellerId, otp, 'ACCOUNT_DELETION');
      }
    } catch {
      await this.auditService.log('SELLER', sellerId, 'OTP_FAILED', request.id);
      throw new BadRequestException('The verification code is incorrect or has expired');
    }

    // Run eligibility check after identity confirmed
    const eligibility = await this.eligibilityService.evaluate(sellerId);
    if (!eligibility.eligible) {
      return { eligible: false, blockingReasons: eligibility.blockingReasons };
    }

    // Open 10-minute window for the confirm step
    const pendingDeletionExpiresAt = new Date(Date.now() + this.OTP_VERIFIED_WINDOW_MS);
    await this.prisma.sellerAccount.update({
      where: { id: sellerId },
      data: { pendingDeletionExpiresAt },
    });

    await this.auditService.log('SELLER', sellerId, 'OTP_VERIFIED', request.id);

    return { eligible: true, verifiedUntil: pendingDeletionExpiresAt };
  }

  // ─── Confirm (reason + terms + schedule) ──────────────────────────────────

  async confirm(sellerId: string, dto: ConfirmSellerDeletionDto) {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller) throw new NotFoundException('Seller account not found');
    if (seller.status !== 'ACTIVE') throw new BadRequestException('No active deletion request found');

    if (!seller.pendingDeletionExpiresAt || new Date() > seller.pendingDeletionExpiresAt) {
      throw new BadRequestException('OTP verification expired. Please verify your identity again.');
    }

    const request = await this.prisma.sellerDeletionRequest.findFirst({
      where: { sellerId, status: 'PENDING_VERIFICATION' },
      orderBy: { initiatedAt: 'desc' },
    });
    if (!request) throw new NotFoundException('No pending deletion request found. Please start again.');

    await this.sellerOtpService.cleanupOtps(request.otpIdentifier, 'ACCOUNT_DELETION');

    const scheduledDeletionAt = new Date(Date.now() + this.RECOVERY_WINDOW_MS);

    await this.prisma.$transaction([
      this.prisma.sellerAccount.update({
        where: { id: sellerId },
        data: {
          status: 'PENDING_DELETION',
          pendingDeletionAt: new Date(),
          scheduledDeletionAt,
          pendingDeletionExpiresAt: null,
          emailHashHmac: hashIdentifier(seller.email),
          mobileHashHmac: hashIdentifier(seller.mobile),
        },
      }),
      this.prisma.sellerDeletionRequest.update({
        where: { id: request.id },
        data: {
          status: 'PENDING_DELETION',
          reasonCategory: dto.reasonCategory,
          customReason: dto.customReason,
          verifiedAt: new Date(),
          scheduledDeletionAt,
        },
      }),
    ]);

    await this.deletionQueue.add(
      'process-deletion',
      { sellerId },
      {
        delay: this.RECOVERY_WINDOW_MS,
        jobId: `seller-deletion-${sellerId}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 60_000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    await this.auditService.log('SELLER', sellerId, 'PENDING_DELETION_STARTED', request.id, { scheduledDeletionAt });

    return {
      message: 'Account deletion scheduled. You have 7 days to log in and cancel.',
      scheduledDeletionAt,
    };
  }

  // ─── Recovery ──────────────────────────────────────────────────────────────

  async recoverViaLogin(sellerId: string): Promise<void> {
    const seller = await this.prisma.sellerAccount.findUnique({ where: { id: sellerId } });
    if (!seller || seller.status !== 'PENDING_DELETION') return;

    const job = await this.deletionQueue.getJob(`seller-deletion-${sellerId}`);
    if (job) await job.remove();

    await this.prisma.$transaction([
      this.prisma.sellerAccount.update({
        where: { id: sellerId },
        data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
      }),
      this.prisma.sellerDeletionRequest.updateMany({
        where: { sellerId, status: 'PENDING_DELETION' },
        data: { status: 'RECOVERED', recoveredAt: new Date() },
      }),
    ]);

    await this.auditService.log('SELLER', sellerId, 'RECOVERED_VIA_LOGIN');
    this.logger.log(`Seller ${sellerId} recovered from pending deletion via login`);
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private assertDeletable(seller: { status: string }) {
    if (seller.status === 'DELETED') throw new BadRequestException('This account has already been deleted');
    if (seller.status === 'SUSPENDED') throw new BadRequestException('Suspended accounts cannot be deleted. Contact support.');
    if (seller.status === 'PENDING_DELETION') throw new ConflictException('A deletion request is already pending for this account');
  }

  private async cancelPendingVerifications(sellerId: string) {
    await this.prisma.sellerDeletionRequest.updateMany({
      where: { sellerId, status: 'PENDING_VERIFICATION' },
      data: { status: 'CANCELLED' },
    });
  }

  private async findPendingRequest(sellerId: string, method: 'MOBILE_OTP' | 'EMAIL_OTP') {
    const request = await this.prisma.sellerDeletionRequest.findFirst({
      where: { sellerId, status: 'PENDING_VERIFICATION', verificationMethod: method },
      orderBy: { initiatedAt: 'desc' },
    });
    if (!request) throw new NotFoundException('The verification code is incorrect or has expired');
    return request;
  }
}
