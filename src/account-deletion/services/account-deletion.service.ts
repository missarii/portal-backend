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
import { OtpService } from '../../auth/services/otp.service';
import { EmailVerificationService } from '../../user-personal-info/services/email-verification.service';
import { BuyerEligibilityService } from './buyer-eligibility.service';
import { BuyerAnonymizationService } from './buyer-anonymization.service';
import { DeletionAuditService } from './deletion-audit.service';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { ConfirmDeletionDto } from '../dto/confirm-deletion.dto';
import { hashIdentifier } from '../../common/helpers/identifier-hash.helper';

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);
  private readonly RECOVERY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
  private readonly OTP_VERIFIED_WINDOW_MS = 10 * 60 * 1000; // 10 minutes to complete confirm step

  constructor(
    private prisma: PrismaService,
    private otpService: OtpService,
    private emailVerificationService: EmailVerificationService,
    private eligibilityService: BuyerEligibilityService,
    private anonymizationService: BuyerAnonymizationService,
    private auditService: DeletionAuditService,
    @InjectQueue('buyer-account-deletion') private deletionQueue: Queue,
  ) {}

  async getStatus(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true, scheduledDeletionAt: true, pendingDeletionAt: true, isAnonymized: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const request = await this.prisma.accountDeletionRequest.findFirst({
      where: { userId },
      orderBy: { initiatedAt: 'desc' },
    });

    return {
      status: user.status,
      scheduledDeletionAt: user.scheduledDeletionAt,
      pendingDeletionAt: user.pendingDeletionAt,
      currentRequest: request
        ? { id: request.id, status: request.status, initiatedAt: request.initiatedAt }
        : null,
    };
  }

  // ─── Send OTP ──────────────────────────────────────────────────────────────

  async sendMobileOtp(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    this.assertDeletable(user);
    if (!user.mobile) throw new BadRequestException('No mobile number on this account. Use email verification.');

    await this.cancelPendingVerifications(userId);
    await this.prisma.accountDeletionRequest.create({
      data: { userId, verificationMethod: 'MOBILE_OTP', otpIdentifier: user.mobile, status: 'PENDING_VERIFICATION' },
    });

    const result = await this.otpService.createOtp(user.mobile, 'ACCOUNT_DELETION');
    await this.auditService.log('BUYER', userId, 'OTP_SENT', undefined, { method: 'MOBILE_OTP' });

    return {
      message: result.alreadySent ? 'OTP already sent recently' : 'Verification code sent to your mobile number',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  async sendEmailOtp(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    this.assertDeletable(user);
    if (!user.email) throw new BadRequestException('No email address on this account. Use mobile verification.');

    await this.cancelPendingVerifications(userId);
    await this.prisma.accountDeletionRequest.create({
      data: { userId, verificationMethod: 'EMAIL_OTP', otpIdentifier: user.email, status: 'PENDING_VERIFICATION' },
    });

    const result = await this.emailVerificationService.sendEmailOtp(user.email, userId, 'ACCOUNT_DELETION');
    await this.auditService.log('BUYER', userId, 'OTP_SENT', undefined, { method: 'EMAIL_OTP' });

    return {
      message: result.alreadySent ? 'OTP already sent recently' : 'Verification code sent to your email address',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  // ─── Resend OTP ────────────────────────────────────────────────────────────

  async resendMobileOtp(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.mobile) throw new BadRequestException('No mobile number on this account.');

    const request = await this.findPendingRequest(userId, 'MOBILE_OTP');
    const result = await this.otpService.createOtp(user.mobile, 'ACCOUNT_DELETION');

    return {
      message: result.alreadySent ? 'Please wait before requesting another code' : 'Verification code resent to your mobile number',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  async resendEmailOtp(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (!user.email) throw new BadRequestException('No email address on this account.');

    await this.findPendingRequest(userId, 'EMAIL_OTP');
    const result = await this.emailVerificationService.sendEmailOtp(user.email, userId, 'ACCOUNT_DELETION');

    return {
      message: result.alreadySent ? 'Please wait before requesting another code' : 'Verification code resent to your email address',
      expiresAt: result.expiresAt,
      resendCooldown: result.remainingSeconds ?? parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  // ─── Verify OTP ────────────────────────────────────────────────────────────

  async verifyMobileOtp(userId: string, dto: VerifyOtpDto) {
    return this.verifyOtp(userId, dto.code, 'MOBILE_OTP');
  }

  async verifyEmailOtp(userId: string, dto: VerifyOtpDto) {
    return this.verifyOtp(userId, dto.code, 'EMAIL_OTP');
  }

  private async verifyOtp(userId: string, otp: string, method: 'MOBILE_OTP' | 'EMAIL_OTP') {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== 'ACTIVE') throw new BadRequestException('No active deletion request found');

    const request = await this.findPendingRequest(userId, method);

    // Verify OTP
    try {
      if (method === 'MOBILE_OTP') {
        await this.otpService.verifyOtp(request.otpIdentifier, otp, 'ACCOUNT_DELETION');
      } else {
        await this.emailVerificationService.verifyEmailOtp(request.otpIdentifier, otp, userId, 'ACCOUNT_DELETION');
      }
    } catch {
      await this.auditService.log('BUYER', userId, 'OTP_FAILED', request.id);
      throw new BadRequestException('The verification code is incorrect or has expired');
    }

    // Run eligibility check after identity confirmed
    const eligibility = await this.eligibilityService.evaluate(userId);
    if (!eligibility.eligible) {
      return { eligible: false, blockingReasons: eligibility.blockingReasons };
    }

    // Open 10-minute window for the confirm step
    const pendingDeletionExpiresAt = new Date(Date.now() + this.OTP_VERIFIED_WINDOW_MS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { pendingDeletionExpiresAt },
    });

    await this.auditService.log('BUYER', userId, 'OTP_VERIFIED', request.id);

    return { eligible: true, verifiedUntil: pendingDeletionExpiresAt };
  }

  // ─── Confirm (reason + terms + schedule) ──────────────────────────────────

  async confirm(userId: string, dto: ConfirmDeletionDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== 'ACTIVE') throw new BadRequestException('No active deletion request found');

    // Check OTP verification window is still active
    if (!user.pendingDeletionExpiresAt || new Date() > user.pendingDeletionExpiresAt) {
      throw new BadRequestException('OTP verification expired. Please verify your identity again.');
    }

    const request = await this.prisma.accountDeletionRequest.findFirst({
      where: { userId, status: 'PENDING_VERIFICATION' },
      orderBy: { initiatedAt: 'desc' },
    });
    if (!request) throw new NotFoundException('No pending deletion request found. Please start again.');

    // Clean up OTPs
    await this.otpService.cleanupOtps(request.otpIdentifier, 'ACCOUNT_DELETION');

    const scheduledDeletionAt = new Date(Date.now() + this.RECOVERY_WINDOW_MS);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          status: 'PENDING_DELETION',
          pendingDeletionAt: new Date(),
          scheduledDeletionAt,
          pendingDeletionExpiresAt: null,
          emailHashHmac: user.email ? hashIdentifier(user.email) : undefined,
          mobileHashHmac: user.mobile ? hashIdentifier(user.mobile) : undefined,
        },
      }),
      this.prisma.accountDeletionRequest.update({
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
      { userId },
      {
        delay: this.RECOVERY_WINDOW_MS,
        jobId: `buyer-deletion-${userId}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 60_000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    await this.auditService.log('BUYER', userId, 'PENDING_DELETION_STARTED', request.id, { scheduledDeletionAt });

    return {
      message: 'Account deletion scheduled. You have 7 days to log in and cancel.',
      scheduledDeletionAt,
    };
  }

  // ─── Recovery ──────────────────────────────────────────────────────────────

  async recoverViaLogin(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'PENDING_DELETION') return;

    const job = await this.deletionQueue.getJob(`buyer-deletion-${userId}`);
    if (job) await job.remove();

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
      }),
      this.prisma.accountDeletionRequest.updateMany({
        where: { userId, status: 'PENDING_DELETION' },
        data: { status: 'RECOVERED', recoveredAt: new Date() },
      }),
    ]);

    await this.auditService.log('BUYER', userId, 'RECOVERED_VIA_LOGIN');
    this.logger.log(`Buyer ${userId} recovered from pending deletion via login`);
  }

  // ─── Private helpers ───────────────────────────────────────────────────────

  private assertDeletable(user: { status: string }) {
    if (user.status === 'DELETED') throw new BadRequestException('This account has already been deleted');
    if (user.status === 'SUSPENDED') throw new BadRequestException('Suspended accounts cannot be deleted. Contact support.');
    if (user.status === 'PENDING_DELETION') throw new ConflictException('A deletion request is already pending for this account');
  }

  private async cancelPendingVerifications(userId: string) {
    await this.prisma.accountDeletionRequest.updateMany({
      where: { userId, status: 'PENDING_VERIFICATION' },
      data: { status: 'CANCELLED' },
    });
  }

  private async findPendingRequest(userId: string, method: 'MOBILE_OTP' | 'EMAIL_OTP') {
    const request = await this.prisma.accountDeletionRequest.findFirst({
      where: { userId, status: 'PENDING_VERIFICATION', verificationMethod: method },
      orderBy: { initiatedAt: 'desc' },
    });
    if (!request) throw new NotFoundException('The verification code is incorrect or has expired');
    return request;
  }
}
