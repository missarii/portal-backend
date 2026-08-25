import {
  Injectable,
  ConflictException,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { OtpService } from './otp.service';
import { OtpPurpose } from '@prisma/client';
import { PasswordService } from './password.service';
import { UserIdGeneratorService } from './user-id-generator.service';
import { SmsService } from './sms.service';
import { EmailService } from '../../user-personal-info/services/email.service';
import { UnauthorizedException } from '@nestjs/common';
import { SignupMobileDto } from '../dto/signup-mobile.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { SetPasswordDto } from '../dto/set-password.dto';

/**
 * Main authentication service handling signup flow
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private otpService: OtpService,
    private passwordService: PasswordService,
    private userIdGenerator: UserIdGeneratorService,
    private smsService: SmsService,
    private emailService: EmailService,
    @InjectQueue('buyer-account-deletion') private buyerDeletionQueue: Queue,
  ) { }

  /**
   * Step 1: Initiate signup with mobile number
   * Validates mobile number and sends OTP
   */
  async initiateSignup(dto: SignupMobileDto) {
    const { mobile, termsAccepted } = dto;

    // Check if terms are accepted
    if (!termsAccepted) {
      throw new BadRequestException('Please agree to terms to sign up');
    }

    // Check if mobile number is already registered
    const existingUser = await this.prisma.user.findUnique({
      where: { mobile },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this number');
    }

    // Generate and send OTP with SIGNUP purpose
    const otpResult = await this.otpService.createOtp(mobile, 'SIGNUP');

    // Handle case where OTP was already sent recently
    if (otpResult.alreadySent) {
      return {
        message: 'OTP has already been sent recently',
        mobile,
        expiresAt: otpResult.expiresAt,
        resendCooldown: otpResult.remainingSeconds,
      };
    }

    return {
      message: 'OTP sent successfully to your mobile number',
      mobile,
      expiresAt: otpResult.expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * Step 2: Verify OTP code
   */
  async verifyOtp(dto: VerifyOtpDto) {
    const { mobile, code } = dto;

    await this.otpService.verifyOtp(mobile, code, 'SIGNUP');

    return {
      message: 'OTP verified successfully',
      mobile,
      nextStep: 'set-password',
    };
  }

  /**
   * Step 3: Set password and complete registration
   */
  async setPassword(dto: SetPasswordDto) {
    const { mobile, password, confirmPassword } = dto;

    // Verify passwords match
    if (password !== confirmPassword) {
      throw new BadRequestException('Password does not match');
    }

    // Validate password strength
    const validation = this.passwordService.validatePasswordStrength(password);
    if (!validation.isValid) {
      throw new BadRequestException(validation.errors.join(', '));
    }

    // Check if OTP was verified with SIGNUP purpose
    const hasVerifiedOtp = await this.otpService.hasVerifiedOtp(mobile, 'SIGNUP');
    if (!hasVerifiedOtp) {
      throw new BadRequestException('Please verify your mobile number first');
    }

    // Hash password
    const { hash, salt } = await this.passwordService.hashPassword(password);

    // Generate unique user ID
    const userId = this.userIdGenerator.generateUserId(
      process.env.DEFAULT_COUNTRY_CODE || 'LK',
    );

    // Create user
    const user = await this.prisma.user.create({
      data: {
        userId,
        mobile,
        mobileVerified: true,
        passwordHash: hash,
        salt,
        termsAccepted: true,
        termsAcceptedAt: new Date(),
        status: 'ACTIVE',
        authMethod: 'PASSWORD',
      },
    });

    // Clean up SIGNUP OTPs
    await this.otpService.cleanupOtps(mobile, 'SIGNUP');

    // Generate JWT token
    const token = this.generateToken(user.id, user.userId, user.mobile ?? '');

    return {
      message: 'Registration completed successfully',
      user: {
        id: user.userId,
        mobile: user.mobile,
        mobileVerified: user.mobileVerified,
        createdAt: user.createdAt,
      },
      token,
    };
  }

  /**
   * Resend OTP to mobile number
   */
  async resendOtp(mobile: string) {
    // Check if mobile is already registered
    const existingUser = await this.prisma.user.findUnique({
      where: { mobile },
    });

    if (existingUser) {
      throw new ConflictException('Unable to register this number');
    }

    const otpResult = await this.otpService.createOtp(mobile, 'SIGNUP');

    // Handle case where OTP was already sent recently
    if (otpResult.alreadySent) {
      return {
        message: 'OTP has already been sent recently',
        mobile,
        expiresAt: otpResult.expiresAt,
        resendCooldown: otpResult.remainingSeconds,
      };
    }

    return {
      message: 'OTP resent successfully',
      mobile,
      expiresAt: otpResult.expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * Login using email or mobile and password
   */
  async loginWithPassword(identifier: string, password: string) {
    // find user by email or mobile
    const where = identifier.match(/^7\d{8}$/) ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Incorrect email, phone or password');
    }

    this.assertUserLoginable(user);

    const valid = await this.passwordService.comparePassword(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Incorrect email, phone or password');
    }

    const accountRecovered = await this.recoverIfPendingDeletion(user);

    // Update lastLoginAt
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const token = this.generateToken(user.id, user.userId, user.mobile || '');

    return {
      message: accountRecovered ? 'Welcome back! Your account deletion has been cancelled.' : 'Login successful',
      accountRecovered,
      user: {
        id: user.userId,
        mobile: user.mobile,
        email: user.email,
        mobileVerified: user.mobileVerified,
        emailVerified: user.emailVerified,
      },
      token,
    };
  }

  /**
   * Send login OTP to identifier (mobile or email)
   */
  async sendLoginCode(identifier: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);

    // Ensure user exists
    const where = isMobile ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });
    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    this.assertUserLoginable(user);

    if (isMobile) {
      const otpResult = await this.otpService.createOtp(identifier, 'LOGIN');

      // Handle case where OTP was already sent recently
      if (otpResult.alreadySent) {
        return {
          message: 'OTP has already been sent recently',
          identifier,
          expiresAt: otpResult.expiresAt,
          resendCooldown: otpResult.remainingSeconds,
        };
      }

      return {
        message: 'OTP sent to mobile',
        identifier,
        expiresAt: otpResult.expiresAt,
        resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
      };
    }

    // For email, reuse emailService and store OTP in prisma otp table
    // Check cooldown with LOGIN purpose
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: identifier,
        purpose: 'LOGIN',
        createdAt: { gte: new Date(Date.now() - (parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10) * 1000)) },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const remainingSeconds = Math.ceil((parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10) * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000);

      // Return friendly info so client can proceed to OTP entry screen
      return {
        message: 'OTP has already been sent recently',
        identifier,
        expiresAt: recentOtp.expiresAt,
        resendCooldown: remainingSeconds,
      };
    }

    // generate code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + (parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10) * 1000));

    await this.prisma.otp.create({ data: { mobile: identifier, code, expiresAt, purpose: 'LOGIN', userId: user.id } });

    const sent = await this.emailService.sendOtpEmail(identifier, code);

    return {
      message: sent ? 'OTP sent to email' : 'OTP generated (delivery may have failed)',
      identifier,
      expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * Resend login OTP to identifier (mobile or email)
   */
  async resendLoginCode(identifier: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);
    const OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);

    // Ensure user exists
    const where = isMobile ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });
    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    if (isMobile) {
      // Check cooldown for mobile OTP with LOGIN purpose
      const recentOtp = await this.prisma.otp.findFirst({
        where: {
          mobile: identifier,
          purpose: 'LOGIN',
          createdAt: { gte: new Date(Date.now() - OTP_RESEND_COOLDOWN * 1000) },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (recentOtp) {
        const remainingSeconds = Math.ceil(
          (OTP_RESEND_COOLDOWN * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
        );

        // Return friendly info so client can proceed to OTP entry screen
        return {
          message: 'OTP has already been sent recently',
          identifier,
          expiresAt: recentOtp.expiresAt,
          resendCooldown: remainingSeconds,
        };
      }

      const otpResult = await this.otpService.createOtp(identifier, 'LOGIN');

      // Handle case where OTP was already sent recently (double check)
      if (otpResult.alreadySent) {
        return {
          message: 'OTP has already been sent recently',
          identifier,
          expiresAt: otpResult.expiresAt,
          resendCooldown: otpResult.remainingSeconds,
        };
      }

      return {
        message: 'OTP resent to mobile',
        identifier,
        expiresAt: otpResult.expiresAt,
        resendCooldown: OTP_RESEND_COOLDOWN,
      };
    }

    // For email
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: identifier,
        purpose: 'LOGIN',
        createdAt: { gte: new Date(Date.now() - OTP_RESEND_COOLDOWN * 1000) },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const remainingSeconds = Math.ceil(
        (OTP_RESEND_COOLDOWN * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
      );

      // Return friendly info so client can proceed to OTP entry screen
      return {
        message: 'OTP has already been sent recently',
        identifier,
        expiresAt: recentOtp.expiresAt,
        resendCooldown: remainingSeconds,
      };
    }

    // Generate new code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + (parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10) * 1000));

    await this.prisma.otp.create({ data: { mobile: identifier, code, expiresAt, purpose: 'LOGIN', userId: user.id } });

    const sent = await this.emailService.sendOtpEmail(identifier, code);

    return {
      message: sent ? 'OTP resent to email' : 'OTP generated (delivery may have failed)',
      identifier,
      expiresAt,
      resendCooldown: OTP_RESEND_COOLDOWN,
    };
  }

  /**
   * Verify login OTP and return token
   */
  async verifyLoginCode(identifier: string, code: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);

    if (isMobile) {
      await this.otpService.verifyOtp(identifier, code, 'LOGIN');
      const user = await this.prisma.user.findUnique({ where: { mobile: identifier } });
      if (!user) throw new NotFoundException('Please enter a valid email or phone');

      this.assertUserLoginable(user);

      const accountRecovered = await this.recoverIfPendingDeletion(user);

      await this.prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      await this.otpService.cleanupOtps(identifier, 'LOGIN');

      const token = this.generateToken(user.id, user.userId, user.mobile || '');
      return {
        message: accountRecovered ? 'Welcome back! Your account deletion has been cancelled.' : 'Login successful',
        accountRecovered,
        token,
        user: { id: user.userId, mobile: user.mobile, email: user.email, mobileVerified: user.mobileVerified, emailVerified: user.emailVerified },
      };
    }

    // email path
    const otp = await this.prisma.otp.findFirst({ where: { mobile: identifier, code, purpose: 'LOGIN', verified: false }, orderBy: { createdAt: 'desc' } });
    if (!otp) throw new BadRequestException('Invalid OTP code');
    if (new Date() > otp.expiresAt) throw new BadRequestException('The code you entered has expired');

    await this.prisma.otp.update({ where: { id: otp.id }, data: { verified: true } });

    const user = await this.prisma.user.findUnique({ where: { id: otp.userId } });
    if (!user) throw new NotFoundException('Please enter a valid email or phone');

    this.assertUserLoginable(user);

    const accountRecovered = await this.recoverIfPendingDeletion(user);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await this.prisma.otp.deleteMany({ where: { mobile: identifier, purpose: 'LOGIN' } });

    const token = this.generateToken(user.id, user.userId, user.mobile || '');
    return {
      message: accountRecovered ? 'Welcome back! Your account deletion has been cancelled.' : 'Login successful',
      accountRecovered,
      token,
      user: { id: user.userId, mobile: user.mobile, email: user.email, mobileVerified: user.mobileVerified, emailVerified: user.emailVerified },
    };
  }

  private assertUserLoginable(user: { status: string; isAnonymized: boolean }) {
    if (user.status === 'DELETED' || user.isAnonymized) {
      throw new UnauthorizedException('This account no longer exists');
    }
    if (user.status === 'SUSPENDED') {
      throw new UnauthorizedException('Your account has been suspended. Contact support.');
    }
  }

  private async recoverIfPendingDeletion(user: { id: string; status: string }): Promise<boolean> {
    if (user.status !== 'PENDING_DELETION') return false;

    const job = await this.buyerDeletionQueue.getJob(`buyer-deletion-${user.id}`);
    if (job) await job.remove();

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
      }),
      this.prisma.accountDeletionRequest.updateMany({
        where: { userId: user.id, status: 'PENDING_DELETION' },
        data: { status: 'RECOVERED', recoveredAt: new Date() },
      }),
    ]);

    this.logger.log(`Buyer ${user.id} recovered from pending deletion via login`);
    return true;
  }

  /**
   * Generate JWT token for authenticated user
   */
  private generateToken(id: string, userId: string, mobile: string): string {
    const payload = { sub: id, userId, mobile };
    return this.jwtService.sign(payload);
  }

  /**
   * Validate JWT token and return user
   */
  async validateUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    return user;
  }

  /**
   * Forgot Password: Step 1 - Request OTP to registered email or mobile
   */
  async requestPasswordReset(identifier: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);

    // Ensure user exists
    const where = isMobile ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });
    if (!user) {
      throw new NotFoundException('Incorrect email or phone');
    }

    if (isMobile) {
      const otpResult = await this.otpService.createOtp(identifier, 'PASSWORD_RESET');

      // Handle case where OTP was already sent recently
      if (otpResult.alreadySent) {
        return {
          message: 'OTP has already been sent recently',
          identifier,
          expiresAt: otpResult.expiresAt,
          resendCooldown: otpResult.remainingSeconds,
        };
      }

      return {
        message: 'OTP sent to your mobile number',
        identifier,
        expiresAt: otpResult.expiresAt,
      };
    }

    // For email, generate OTP and store with PASSWORD_RESET purpose
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: identifier,
        purpose: 'PASSWORD_RESET',
        createdAt: { gte: new Date(Date.now() - (parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10) * 1000)) },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const remainingSeconds = Math.ceil((parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10) * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000);

      return {
        message: 'OTP has already been sent recently',
        identifier,
        expiresAt: recentOtp.expiresAt,
        resendCooldown: remainingSeconds,
      };
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + (parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10) * 1000));

    await this.prisma.otp.create({ data: { mobile: identifier, code, expiresAt, purpose: 'PASSWORD_RESET', userId: user.id } });

    await this.emailService.sendOtpEmail(identifier, code);

    return {
      message: 'OTP sent to your email address',
      identifier,
      expiresAt,
    };
  }

  /**
   * Forgot Password: Step 2 - Verify OTP code
   */
  async verifyResetOtp(identifier: string, code: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);

    if (isMobile) {
      await this.otpService.verifyOtp(identifier, code, 'PASSWORD_RESET');
      return {
        message: 'OTP verified successfully. You may now reset your password.',
        identifier,
      };
    }

    // email path with PASSWORD_RESET purpose
    const otp = await this.prisma.otp.findFirst({ where: { mobile: identifier, code, purpose: 'PASSWORD_RESET', verified: false }, orderBy: { createdAt: 'desc' } });
    if (!otp) throw new BadRequestException('Invalid OTP code');
    if (new Date() > otp.expiresAt) throw new BadRequestException('The code you entered has expired');

    await this.prisma.otp.update({ where: { id: otp.id }, data: { verified: true } });

    return {
      message: 'OTP verified successfully. You may now reset your password.',
      identifier,
    };
  }

  /**
   * Forgot Password: Step 3 - Reset password with new password
   */
  async resetPassword(identifier: string, newPassword: string, confirmPassword: string) {
    // Verify passwords match
    if (newPassword !== confirmPassword) {
      throw new BadRequestException('Password does not match');
    }

    // Validate password strength
    const validation = this.passwordService.validatePasswordStrength(newPassword);
    if (!validation.isValid) {
      throw new BadRequestException(validation.errors.join(', '));
    }

    const isMobile = !!identifier.match(/^7\d{8}$/);

    // Find user
    const where = isMobile ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });
    if (!user) {
      throw new NotFoundException('Please enter a valid email or phone');
    }

    // Check if new password is same as old password
    if (user.passwordHash) {
      const isSamePassword = await this.passwordService.comparePassword(newPassword, user.passwordHash);
      if (isSamePassword) {
        throw new ConflictException('Use a different new password');
      }
    }

    // Check if OTP was verified with PASSWORD_RESET purpose
    const verifiedOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: identifier,
        purpose: 'PASSWORD_RESET',
        verified: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verifiedOtp) {
      throw new BadRequestException('Please verify OTP first');
    }

    // Hash new password
    const { hash, salt } = await this.passwordService.hashPassword(newPassword);

    // Update user password
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hash,
        salt,
      },
    });

    // Clean up PASSWORD_RESET OTPs
    await this.prisma.otp.deleteMany({ where: { mobile: identifier, purpose: 'PASSWORD_RESET' } });

    return {
      message: 'Password reset successfully',
      user: {
        id: user.userId,
        mobile: user.mobile,
        email: user.email,
      },
    };
  }

  /**
   * Forgot Password: Resend OTP for password reset
   */
  async resendPasswordResetOtp(identifier: string) {
    const isMobile = !!identifier.match(/^7\d{8}$/);

    // Ensure user exists
    const where = isMobile ? { mobile: identifier } : { email: identifier };
    const user = await this.prisma.user.findFirst({ where });
    if (!user) {
      throw new NotFoundException('Incorrect email or phone');
    }

    // Check cooldown with PASSWORD_RESET purpose
    const cooldownSeconds = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);
    const recentOtp = await this.prisma.otp.findFirst({
      where: {
        mobile: identifier,
        purpose: 'PASSWORD_RESET',
        createdAt: { gte: new Date(Date.now() - cooldownSeconds * 1000) },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (recentOtp) {
      const remainingSeconds = Math.ceil(
        (cooldownSeconds * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
      );

      // Return friendly info so client can proceed to OTP entry screen
      return {
        message: 'OTP has already been sent recently',
        identifier,
        expiresAt: recentOtp.expiresAt,
        resendCooldown: remainingSeconds,
      };
    }

    // Generate and send OTP with PASSWORD_RESET purpose
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(
      Date.now() + parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10) * 1000,
    );

    await this.prisma.otp.create({
      data: { mobile: identifier, code, expiresAt, purpose: 'PASSWORD_RESET', userId: user.id },
    });

    if (isMobile) {
      await this.smsService.sendOtp(identifier, code);
      return {
        message: 'OTP resent to your mobile number',
        identifier,
        expiresAt,
        resendCooldown: cooldownSeconds,
      };
    }

    // Email path
    await this.emailService.sendOtpEmail(identifier, code);
    return {
      message: 'OTP resent to your email address',
      identifier,
      expiresAt,
      resendCooldown: cooldownSeconds,
    };
  }
}
