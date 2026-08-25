import {
  Controller,
  Get,
  Put,
  Post,
  Patch,
  Delete,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { UserProfileService } from '../services/user-personal-info.service';
import { WhatsappService } from '../services/whatsapp.service';
import { EmailVerificationService } from '../services/email-verification.service';
import { UpdateFullNameDto } from '../dto/update-full-name.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';
import { AddWhatsappDto } from '../dto/add-whatsapp.dto';
import { VerifyWhatsappOtpDto } from '../dto/verify-whatsapp-otp.dto';
import { AddEmailDto } from '../dto/add-email.dto';
import { VerifyEmailOtpDto } from '../dto/verify-email-otp.dto';
import { VerifyOldMobileDto, RequestNewMobileDto, VerifyNewMobileDto, VerifyPasswordDto } from '../dto/change-mobile.dto';
import { VerifyOldEmailDto, RequestNewEmailDto, VerifyNewEmailDto } from '../dto/change-email.dto';
import { EmailChangeService } from '../services/email-change.service';
import { MobileChangeService } from '../services/mobile-change.service';
import { WhatsappChangeService } from '../services/whatsapp-change.service';
import { ProfilePictureService } from '../services/profile-picture.service';

/**
 * User Profile Controller
 * Handles all user profile management endpoints
 */
@Controller('user-personal-info')
@UseGuards(JwtAuthGuard)
export class UserProfileController {
  constructor(
    private userProfileService: UserProfileService,
    private whatsappService: WhatsappService,
    private emailVerificationService: EmailVerificationService,
    private mobileChangeService: MobileChangeService,
    private whatsappChangeService: WhatsappChangeService,
    private emailChangeService: EmailChangeService,
    private profilePictureService: ProfilePictureService,
  ) { }

  /**
   * GET /user-personal-info
   * Get complete user profile details
   */
  @Get()
  async getUserProfile(@Request() req) {
    return this.userProfileService.getUserProfile(req.user.id);
  }

  /**
   * GET /user-personal-info/summary
   * Get user profile summary with completeness percentage
   */
  @Get('summary')
  async getProfileSummary(@Request() req) {
    return this.userProfileService.getProfileSummary(req.user.id);
  }

  /**
   * PUT /user-personal-info/full-name
   * Update user's full name
   */
  @Put('full-name')
  @HttpCode(HttpStatus.OK)
  async updateFullName(@Request() req, @Body() dto: UpdateFullNameDto) {
    return this.userProfileService.updateFullName(req.user.id, dto);
  }

  /**
   * PUT /user-personal-info
   * Add or edit profile fields in one request: fullName (required), birthday, gender, nationality
   */
  @Put()
  @HttpCode(HttpStatus.OK)
  async updateProfile(@Request() req, @Body() dto: UpdateProfileDto) {
    return this.userProfileService.updateProfile(req.user.id, dto);
  }

  /**
   * PATCH /user-personal-info/profile-picture
   * Upload or replace the buyer's profile picture.
   * Accepts: JPEG, PNG, WebP — max 5MB.
   * Deletes the previous R2 object if it was uploaded by us (not a social provider URL).
   */
  @Patch('profile-picture')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  async uploadProfilePicture(
    @Request() req,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.profilePictureService.upload(req.user.id, file);
  }

  /**
   * DELETE /user-personal-info/profile-picture
   * Remove the profile picture. Deletes the R2 object if it was uploaded by us.
   */
  @Delete('profile-picture')
  @HttpCode(HttpStatus.OK)
  async removeProfilePicture(@Request() req) {
    return this.profilePictureService.remove(req.user.id);
  }

  /**
   * POST /user-personal-info/whatsapp/send-otp
   * Send OTP to WhatsApp number for verification
   */
  @Post('whatsapp/send-otp')
  @HttpCode(HttpStatus.OK)
  async sendWhatsappOtp(@Request() req, @Body() dto: AddWhatsappDto) {
    const { code, expiresAt } = await this.whatsappService.sendWhatsappOtp(
      dto.whatsappNumber,
      req.user.id,
    );

    return {
      message: 'OTP sent successfully to your WhatsApp number',
      whatsappNumber: dto.whatsappNumber,
      expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * POST /user-personal-info/whatsapp/verify-otp
   * Verify WhatsApp OTP and add WhatsApp number to profile
   */
  @Post('whatsapp/verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyWhatsappOtp(@Request() req, @Body() dto: VerifyWhatsappOtpDto) {
    await this.whatsappService.verifyWhatsappOtp(
      dto.whatsappNumber,
      dto.code,
      req.user.id,
    );

    return {
      message: 'Your WhatsApp number verified and updated successfully',
      whatsappNumber: dto.whatsappNumber,
      whatsappVerified: true,
    };
  }

  /**
   * POST /user-personal-info/whatsapp/resend-otp
   * Resend OTP to WhatsApp number
   */
  @Post('whatsapp/resend-otp')
  @HttpCode(HttpStatus.OK)
  async resendWhatsappOtp(@Request() req, @Body() dto: AddWhatsappDto) {
    const { code, expiresAt } = await this.whatsappService.resendWhatsappOtp(
      dto.whatsappNumber,
      req.user.id,
    );

    return {
      message: 'OTP resent successfully to your WhatsApp number',
      whatsappNumber: dto.whatsappNumber,
      expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * POST /user-personal-info/email/send-otp
   * Send OTP to email address for verification
   */
  @Post('email/send-otp')
  @HttpCode(HttpStatus.OK)
  async sendEmailOtp(@Request() req, @Body() dto: AddEmailDto) {
    const { code, expiresAt } = await this.emailVerificationService.sendEmailOtp(
      dto.email,
      req.user.id,
    );

    return {
      message: 'OTP sent successfully to your email address',
      email: dto.email,
      expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * POST /user-personal-info/email/verify-otp
   * Verify email OTP and add email to profile
   */
  @Post('email/verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyEmailOtp(@Request() req, @Body() dto: VerifyEmailOtpDto) {
    await this.emailVerificationService.verifyEmailOtp(
      dto.email,
      dto.code,
      req.user.id,
    );

    return {
      message: 'Email address verified and added successfully',
      email: dto.email,
      emailVerified: true,
    };
  }

  /**
   * POST /user-personal-info/email/resend-otp
   * Resend OTP to email address
   */
  @Post('email/resend-otp')
  @HttpCode(HttpStatus.OK)
  async resendEmailOtp(@Request() req, @Body() dto: AddEmailDto) {
    const { code, expiresAt } = await this.emailVerificationService.resendEmailOtp(
      dto.email,
      req.user.id,
    );

    return {
      message: 'OTP resent successfully to your email address',
      email: dto.email,
      expiresAt,
      resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
    };
  }

  /**
   * POST /user-personal-info/email/change/send-old-otp
   * Send OTP to the user's current (old) email to verify ownership
   */
  @Post('email/change/send-old-otp')
  @HttpCode(HttpStatus.OK)
  async sendOldEmailOtp(@Request() req) {
    return this.emailChangeService.sendOtpToOldEmail(req.user.id);
  }

  /**
   * POST /user-personal-info/email/change/verify-old
   * Verify OTP sent to old email and allow requesting new email
   */
  @Post('email/change/verify-old')
  @HttpCode(HttpStatus.OK)
  async verifyOldEmail(@Request() req, @Body() dto: VerifyOldEmailDto) {
    const result = await this.emailChangeService.verifyOldEmailAndAllowChange(req.user.id, dto.code);
    return { message: 'Old email verified. You may now request OTP to new email.', ...result };
  }

  /**
   * POST /user-personal-info/email/change/send-mobile-otp
   * Send OTP to the user's current mobile to authorize email change
   */
  @Post('email/change/send-mobile-otp')
  @HttpCode(HttpStatus.OK)
  async sendMobileOtpForEmailChange(@Request() req) {
    return this.emailChangeService.sendOtpToCurrentMobile(req.user.id);
  }

  /**
   * POST /user-personal-info/email/change/verify-mobile
   * Verify OTP sent to current mobile and allow requesting new email
   */
  @Post('email/change/verify-mobile')
  @HttpCode(HttpStatus.OK)
  async verifyMobileForEmailChange(@Request() req, @Body() dto: VerifyOldEmailDto) {
    const result = await this.emailChangeService.verifyMobileOtpAndAllowChange(req.user.id, dto.code);
    return { message: 'Mobile verified. You may now request OTP to new email.', ...result };
  }

  /**
   * POST /user-personal-info/email/change/verify-password
   * Verify user's password and allow requesting new email
   */
  @Post('email/change/verify-password')
  @HttpCode(HttpStatus.OK)
  async verifyPasswordForEmailChange(@Request() req, @Body() dto: VerifyPasswordDto) {
    const result = await this.emailChangeService.verifyPasswordAndAllowChange(req.user.id, dto.password);
    return { message: 'Password verified. You may now request OTP to new email.', ...result };
  }

  /**
   * POST /user-personal-info/email/change/send-new-otp
   * Request OTP to be sent to new email (must have verified old/current recently)
   */
  @Post('email/change/send-new-otp')
  @HttpCode(HttpStatus.OK)
  async sendNewEmailOtp(@Request() req, @Body() dto: RequestNewEmailDto) {
    return this.emailChangeService.requestOtpForNewEmail(req.user.id, dto.newEmail);
  }

  /**
   * POST /user-personal-info/email/change/verify-new
   * Verify OTP sent to new email and finalize change
   */
  @Post('email/change/verify-new')
  @HttpCode(HttpStatus.OK)
  async verifyNewEmail(@Request() req, @Body() dto: VerifyNewEmailDto) {
    return this.emailChangeService.verifyNewEmailAndSave(req.user.id, dto.code);
  }

  /**
   * POST /user-personal-info/mobile/change/send-old-otp
   * Send OTP to the user's current (old) mobile to verify ownership
   */
  @Post('mobile/change/send-old-otp')
  @HttpCode(HttpStatus.OK)
  async sendOldMobileOtp(@Request() req) {
    return this.mobileChangeService.sendOtpToOld(req.user.id);
  }

  /**
   * POST /user-personal-info/mobile/change/send-email-otp
   * Send OTP to the user's registered email to authorize mobile change
   */
  @Post('mobile/change/send-email-otp')
  @HttpCode(HttpStatus.OK)
  async sendEmailOtpForMobileChange(@Request() req) {
    return this.mobileChangeService.sendOtpToEmail(req.user.id);
  }

  /**
   * POST /user-personal-info/mobile/change/verify-password
   * Verify user's password and allow requesting new mobile
   */
  @Post('mobile/change/verify-password')
  @HttpCode(HttpStatus.OK)
  async verifyPasswordForMobileChange(@Request() req, @Body() dto: VerifyPasswordDto) {
    const result = await this.mobileChangeService.verifyPasswordAndAllowChange(req.user.id, dto.password);
    return { message: 'Password verified. You may now request OTP to new number.', ...result };
  }

  /**
   * POST /user-personal-info/mobile/change/verify-email
   * Verify OTP sent to email and allow requesting new mobile
   */
  @Post('mobile/change/verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmailForMobileChange(@Request() req, @Body() dto: VerifyOldMobileDto) {
    const result = await this.mobileChangeService.verifyEmailOtpAndAllowChange(req.user.id, dto.code);
    return { message: 'Email verified. You may now request OTP to new number.', ...result };
  }

  /**
   * POST /user-personal-info/mobile/change/verify-old
   * Verify OTP sent to old mobile to allow setting new number
   */
  @Post('mobile/change/verify-old')
  @HttpCode(HttpStatus.OK)
  async verifyOldMobile(@Request() req, @Body() dto: VerifyOldMobileDto) {
    const result = await this.mobileChangeService.verifyOldOtpAndAllowChange(req.user.id, dto.code);
    return { message: 'Old mobile verified. You may now request OTP to new number.', ...result };
  }

  /**
   * POST /user-personal-info/mobile/change/send-new-otp
   * Request OTP to be sent to new mobile (must have verified old recently)
   */
  @Post('mobile/change/send-new-otp')
  @HttpCode(HttpStatus.OK)
  async sendNewMobileOtp(@Request() req, @Body() dto: RequestNewMobileDto) {
    return this.mobileChangeService.requestOtpForNewMobile(req.user.id, dto.newMobile);
  }

  /**
   * POST /user-personal-info/mobile/change/verify-new
   * Verify OTP sent to new mobile and finalize change
   */
  @Post('mobile/change/verify-new')
  @HttpCode(HttpStatus.OK)
  async verifyNewMobile(@Request() req, @Body() dto: VerifyNewMobileDto) {
    return this.mobileChangeService.verifyNewMobileAndSave(req.user.id, dto.code);
  }

  /**
   * POST /user-personal-info/whatsapp/change/send-old-otp
   * Send OTP to the user's current (old) WhatsApp number to verify ownership
   */
  @Post('whatsapp/change/send-old-otp')
  @HttpCode(HttpStatus.OK)
  async sendOldWhatsappOtp(@Request() req) {
    return this.whatsappChangeService.sendOtpToOld(req.user.id);
  }

  /**
   * POST /user-personal-info/whatsapp/change/verify-old
   * Verify OTP sent to old WhatsApp to allow setting new number
   */
  @Post('whatsapp/change/verify-old')
  @HttpCode(HttpStatus.OK)
  async verifyOldWhatsapp(@Request() req, @Body() dto: VerifyOldMobileDto) {
    const result = await this.whatsappChangeService.verifyOldOtpAndAllowChange(req.user.id, dto.code);
    return { message: 'Old WhatsApp verified. You may now request OTP to new number.', ...result };
  }

  /**
   * POST /user-personal-info/whatsapp/change/send-new-otp
   * Request OTP to be sent to new WhatsApp (must have verified old recently)
   */
  @Post('whatsapp/change/send-new-otp')
  @HttpCode(HttpStatus.OK)
  async sendNewWhatsappOtp(@Request() req, @Body() dto: RequestNewMobileDto) {
    return this.whatsappChangeService.requestOtpForNewWhatsapp(req.user.id, dto.newMobile);
  }

  /**
   * POST /user-personal-info/whatsapp/change/verify-new
   * Verify OTP sent to new WhatsApp and finalize change
   */
  @Post('whatsapp/change/verify-new')
  @HttpCode(HttpStatus.OK)
  async verifyNewWhatsapp(@Request() req, @Body() dto: VerifyNewMobileDto) {
    return this.whatsappChangeService.verifyNewWhatsappAndSave(req.user.id, dto.code);
  }

  /**
   * POST /user-personal-info/whatsapp/change/send-email-otp
   * Send OTP to the user's registered email to authorize WhatsApp change
   */
  @Post('whatsapp/change/send-email-otp')
  @HttpCode(HttpStatus.OK)
  async sendEmailOtpForWhatsappChange(@Request() req) {
    return this.whatsappChangeService.sendOtpToEmail(req.user.id);
  }

  /**
   * POST /user-personal-info/whatsapp/change/verify-email
   * Verify OTP sent to email and allow requesting new WhatsApp
   */
  @Post('whatsapp/change/verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmailForWhatsappChange(@Request() req, @Body() dto: VerifyOldMobileDto) {
    const result = await this.whatsappChangeService.verifyEmailOtpAndAllowChange(req.user.id, dto.code);
    return { message: 'Email verified. You may now request OTP to new WhatsApp number.', ...result };
  }

  /**
   * POST /user-personal-info/whatsapp/change/verify-password
   * Verify user's password and allow requesting new WhatsApp
   */
  @Post('whatsapp/change/verify-password')
  @HttpCode(HttpStatus.OK)
  async verifyPasswordForWhatsappChange(@Request() req, @Body() dto: VerifyPasswordDto) {
    const result = await this.whatsappChangeService.verifyPasswordAndAllowChange(req.user.id, dto.password);
    return { message: 'Password verified. You may now request OTP to new WhatsApp number.', ...result };
  }
}
