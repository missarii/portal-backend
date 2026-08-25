import { Controller, Get, Post, Body, Request, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerAccountDeletionService } from '../services/seller-account-deletion.service';
import { VerifySellerOtpDto } from '../dto/verify-seller-otp.dto';
import { ConfirmSellerDeletionDto } from '../dto/confirm-seller-deletion.dto';

@Controller('partners/ecommerce/account/delete')
@UseGuards(SellerJwtAuthGuard)
export class SellerAccountDeletionController {
  constructor(private readonly service: SellerAccountDeletionService) {}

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
  verifyMobileOtp(@Request() req, @Body() dto: VerifySellerOtpDto) {
    return this.service.verifyMobileOtp(req.user.id, dto);
  }

  @Post('verify-email-otp')
  @HttpCode(HttpStatus.OK)
  verifyEmailOtp(@Request() req, @Body() dto: VerifySellerOtpDto) {
    return this.service.verifyEmailOtp(req.user.id, dto);
  }

  // ─── Confirm ───────────────────────────────────────────────────────────────

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Request() req, @Body() dto: ConfirmSellerDeletionDto) {
    return this.service.confirm(req.user.id, dto);
  }
}
