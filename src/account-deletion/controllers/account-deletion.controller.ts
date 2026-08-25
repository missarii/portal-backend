import { Controller, Get, Post, Body, Request, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AccountDeletionService } from '../services/account-deletion.service';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { ConfirmDeletionDto } from '../dto/confirm-deletion.dto';

@Controller('account/delete')
@UseGuards(JwtAuthGuard)
export class AccountDeletionController {
  constructor(private readonly service: AccountDeletionService) {}

  @Get('status')
  getStatus(@Request() req) {
    return this.service.getStatus(req.user.id);
  }

  // ─── Send OTP ──────────────────────────────────────────────────────────────

  @Post('send-mobile-otp')
  @HttpCode(HttpStatus.OK)
  sendMobileOtp(@Request() req) {
    return this.service.sendMobileOtp(req.user.id);
  }

  @Post('send-email-otp')
  @HttpCode(HttpStatus.OK)
  sendEmailOtp(@Request() req) {
    return this.service.sendEmailOtp(req.user.id);
  }

  // ─── Resend OTP ────────────────────────────────────────────────────────────

  @Post('resend-mobile-otp')
  @HttpCode(HttpStatus.OK)
  resendMobileOtp(@Request() req) {
    return this.service.resendMobileOtp(req.user.id);
  }

  @Post('resend-email-otp')
  @HttpCode(HttpStatus.OK)
  resendEmailOtp(@Request() req) {
    return this.service.resendEmailOtp(req.user.id);
  }

  // ─── Verify OTP ────────────────────────────────────────────────────────────

  @Post('verify-mobile-otp')
  @HttpCode(HttpStatus.OK)
  verifyMobileOtp(@Request() req, @Body() dto: VerifyOtpDto) {
    return this.service.verifyMobileOtp(req.user.id, dto);
  }

  @Post('verify-email-otp')
  @HttpCode(HttpStatus.OK)
  verifyEmailOtp(@Request() req, @Body() dto: VerifyOtpDto) {
    return this.service.verifyEmailOtp(req.user.id, dto);
  }

  // ─── Confirm ───────────────────────────────────────────────────────────────

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Request() req, @Body() dto: ConfirmDeletionDto) {
    return this.service.confirm(req.user.id, dto);
  }
}
