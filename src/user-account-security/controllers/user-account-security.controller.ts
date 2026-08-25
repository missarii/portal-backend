import {
    Controller,
    Post,
    Body,
    HttpCode,
    HttpStatus,
    UseGuards,
    Request,
} from '@nestjs/common';
import { ChangePasswordService } from '../services/change-password.service';
import { VerifyChangePasswordOtpDto } from '../dto/verify-change-password-otp.dto';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

/**
 * Controller for user account security operations
 * All endpoints are protected and require authentication
 */
@Controller('user-account-security')
@UseGuards(JwtAuthGuard)
export class UserAccountSecurityController {
    constructor(private changePasswordService: ChangePasswordService) { }

    /**
     * POST /user-account-security/change-password/send-email-otp
     * Send OTP to registered email for password change verification
     */
    @Post('change-password/send-email-otp')
    @HttpCode(HttpStatus.OK)
    async sendEmailOtp(@Request() req) {
        return this.changePasswordService.sendOtpToEmail(req.user.id);
    }

    /**
     * POST /user-account-security/change-password/send-mobile-otp
     * Send OTP to registered mobile for password change verification
     */
    @Post('change-password/send-mobile-otp')
    @HttpCode(HttpStatus.OK)
    async sendMobileOtp(@Request() req) {
        return this.changePasswordService.sendOtpToMobile(req.user.id);
    }

    /**
     * POST /user-account-security/change-password/verify-email-otp
     * Verify email OTP code for password change
     */
    @Post('change-password/verify-email-otp')
    @HttpCode(HttpStatus.OK)
    async verifyEmailOtp(@Request() req, @Body() dto: VerifyChangePasswordOtpDto) {
        return this.changePasswordService.verifyEmailOtp(req.user.id, dto.code);
    }

    /**
     * POST /user-account-security/change-password/verify-mobile-otp
     * Verify mobile OTP code for password change
     */
    @Post('change-password/verify-mobile-otp')
    @HttpCode(HttpStatus.OK)
    async verifyMobileOtp(@Request() req, @Body() dto: VerifyChangePasswordOtpDto) {
        return this.changePasswordService.verifyMobileOtp(req.user.id, dto.code);
    }

    /**
     * POST /user-account-security/change-password
     * Change password after OTP verification
     */
    @Post('change-password')
    @HttpCode(HttpStatus.OK)
    async changePassword(@Request() req, @Body() dto: ChangePasswordDto) {
        return this.changePasswordService.changePassword(
            req.user.id,
            dto.newPassword,
            dto.confirmPassword,
        );
    }
}
