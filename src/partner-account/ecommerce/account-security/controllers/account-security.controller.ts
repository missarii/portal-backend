import {
    Controller,
    Get,
    Post,
    Body,
    HttpCode,
    HttpStatus,
    UseGuards,
    Request,
} from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerAccountSettingsService } from '../services/seller-account-settings.service';
import { SellerChangePasswordService } from '../services/seller-change-password.service';
import { SellerChangeMobileService } from '../services/seller-change-mobile.service';
import { SellerChangeEmailService } from '../services/seller-change-email.service';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { ChangePasswordDto } from '../dto/change-password.dto';
import { RequestNewMobileDto } from '../dto/request-new-mobile.dto';
import { RequestNewEmailDto } from '../dto/request-new-email.dto';
import { VerifyPasswordDto } from '../dto/verify-password.dto';

@Controller('partners/ecommerce/account/settings')
@UseGuards(SellerJwtAuthGuard)
export class AccountSecurityController {
    constructor(
        private readonly settingsService: SellerAccountSettingsService,
        private readonly changePasswordService: SellerChangePasswordService,
        private readonly changeMobileService: SellerChangeMobileService,
        private readonly changeEmailService: SellerChangeEmailService,
    ) {}

    // ─── GET SETTINGS ─────────────────────────────────────────────────────────

    @Get()
    getSettings(@Request() req) {
        return this.settingsService.getSettings(req.user.id);
    }

    // ─── CHANGE PASSWORD ─────────────────────────────────────────────────────

    @Post('change-password/send-email-otp')
    @HttpCode(HttpStatus.OK)
    sendPasswordOtpToEmail(@Request() req) {
        return this.changePasswordService.sendOtpToEmail(req.user.id);
    }

    @Post('change-password/send-mobile-otp')
    @HttpCode(HttpStatus.OK)
    sendPasswordOtpToMobile(@Request() req) {
        return this.changePasswordService.sendOtpToMobile(req.user.id, req.user.mobile);
    }

    @Post('change-password/verify-email-otp')
    @HttpCode(HttpStatus.OK)
    verifyPasswordEmailOtp(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changePasswordService.verifyEmailOtp(req.user.id, dto.code);
    }

    @Post('change-password/verify-mobile-otp')
    @HttpCode(HttpStatus.OK)
    verifyPasswordMobileOtp(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changePasswordService.verifyMobileOtp(req.user.mobile, dto.code);
    }

    @Post('change-password')
    @HttpCode(HttpStatus.OK)
    changePassword(@Request() req, @Body() dto: ChangePasswordDto) {
        return this.changePasswordService.changePassword(
            req.user.id,
            req.user.mobile,
            req.user.email,
            dto.newPassword,
            dto.confirmPassword,
        );
    }

    // ─── CHANGE MOBILE ────────────────────────────────────────────────────────

    @Post('mobile/change/send-old-otp')
    @HttpCode(HttpStatus.OK)
    sendOldMobileOtp(@Request() req) {
        return this.changeMobileService.sendOtpToCurrentMobile(req.user.id, req.user.mobile);
    }

    @Post('mobile/change/send-email-otp')
    @HttpCode(HttpStatus.OK)
    sendEmailOtpForMobileChange(@Request() req) {
        return this.changeMobileService.sendOtpToEmail(req.user.id);
    }

    @Post('mobile/change/verify-old')
    @HttpCode(HttpStatus.OK)
    verifyOldMobile(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeMobileService.verifyCurrentMobileOtp(req.user.id, req.user.mobile, dto.code);
    }

    @Post('mobile/change/verify-email')
    @HttpCode(HttpStatus.OK)
    verifyEmailForMobileChange(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeMobileService.verifyEmailOtp(req.user.id, dto.code);
    }

    @Post('mobile/change/verify-password')
    @HttpCode(HttpStatus.OK)
    verifyPasswordForMobileChange(@Request() req, @Body() dto: VerifyPasswordDto) {
        return this.changeMobileService.verifyPassword(req.user.id, dto.password);
    }

    @Post('mobile/change/send-new-otp')
    @HttpCode(HttpStatus.OK)
    sendNewMobileOtp(@Request() req, @Body() dto: RequestNewMobileDto) {
        return this.changeMobileService.requestNewMobile(req.user.id, dto.newMobile);
    }

    @Post('mobile/change/verify-new')
    @HttpCode(HttpStatus.OK)
    verifyNewMobile(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeMobileService.verifyNewMobile(req.user.id, dto.code);
    }

    // ─── CHANGE EMAIL ─────────────────────────────────────────────────────────

    @Post('email/change/send-old-otp')
    @HttpCode(HttpStatus.OK)
    sendOldEmailOtp(@Request() req) {
        return this.changeEmailService.sendOtpToCurrentEmail(req.user.id);
    }

    @Post('email/change/send-mobile-otp')
    @HttpCode(HttpStatus.OK)
    sendMobileOtpForEmailChange(@Request() req) {
        return this.changeEmailService.sendOtpToMobile(req.user.id, req.user.mobile);
    }

    @Post('email/change/verify-old')
    @HttpCode(HttpStatus.OK)
    verifyOldEmail(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeEmailService.verifyCurrentEmailOtp(req.user.id, dto.code);
    }

    @Post('email/change/verify-mobile')
    @HttpCode(HttpStatus.OK)
    verifyMobileForEmailChange(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeEmailService.verifyMobileOtp(req.user.id, req.user.mobile, dto.code);
    }

    @Post('email/change/verify-password')
    @HttpCode(HttpStatus.OK)
    verifyPasswordForEmailChange(@Request() req, @Body() dto: VerifyPasswordDto) {
        return this.changeEmailService.verifyPassword(req.user.id, dto.password);
    }

    @Post('email/change/send-new-otp')
    @HttpCode(HttpStatus.OK)
    sendNewEmailOtp(@Request() req, @Body() dto: RequestNewEmailDto) {
        return this.changeEmailService.requestNewEmail(req.user.id, dto.newEmail);
    }

    @Post('email/change/verify-new')
    @HttpCode(HttpStatus.OK)
    verifyNewEmail(@Request() req, @Body() dto: VerifyOtpDto) {
        return this.changeEmailService.verifyNewEmail(req.user.id, dto.code);
    }
}
