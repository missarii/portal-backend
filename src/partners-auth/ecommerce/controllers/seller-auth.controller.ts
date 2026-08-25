import {
    Controller,
    Post,
    Body,
    HttpCode,
    HttpStatus,
    Req,
} from '@nestjs/common';
import { Request } from 'express';
import { SellerAuthService } from '../services/seller-auth.service';
import {
    SellerSignupInitiateDto,
    SellerVerifyMobileOtpDto,
    SellerAddEmailDto,
    SellerVerifyEmailOtpDto,
    SellerResendMobileOtpDto,
    SellerLoginDto,
    SellerLoginGetCodeDto,
    SellerLoginVerifyCodeDto,
    SellerForgotPasswordRequestDto,
    SellerForgotPasswordVerifyOtpDto,
    SellerResetPasswordDto,
    SellerForgotPasswordResendOtpDto,
} from '../dto';

/**
 * Seller Authentication Controller
 * Handles all seller authentication endpoints for ecommerce partners
 * 
 * Base path: /partners/ecommerce/auth
 * 
 * Signup Flow:
 * 1. POST /signup/initiate - Mobile + Password + Terms → Send mobile OTP
 * 2. POST /signup/verify-mobile-otp - Verify mobile OTP
 * 3. POST /signup/add-email - Add email → Send email OTP
 * 4. POST /signup/verify-email - Verify email OTP → Create account
 * 
 * Login Methods:
 * - POST /login - Password login (email or mobile + password)
 * - POST /login/get-code - Request login OTP
 * - POST /login/verify-code - Verify OTP and login
 */
@Controller('partners/ecommerce/auth')
export class SellerAuthController {
    constructor(private sellerAuthService: SellerAuthService) { }

    /**
     * POST /partners/ecommerce/auth/signup/initiate
     * Step 1: Initiate signup with mobile, password, and terms acceptance
     * Sends OTP to the provided mobile number
     */
    @Post('signup/initiate')
    @HttpCode(HttpStatus.OK)
    async initiateSignup(@Body() dto: SellerSignupInitiateDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.initiateSignup(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/signup/verify-mobile-otp
     * Step 2: Verify mobile OTP code
     */
    @Post('signup/verify-mobile-otp')
    @HttpCode(HttpStatus.OK)
    async verifyMobileOtp(@Body() dto: SellerVerifyMobileOtpDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.verifyMobileOtp(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/signup/add-email
     * Step 3: Add email address and send OTP
     */
    @Post('signup/add-email')
    @HttpCode(HttpStatus.OK)
    async addEmail(@Body() dto: SellerAddEmailDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.addEmail(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/signup/verify-email
     * Step 4: Verify email OTP and complete registration
     */
    @Post('signup/verify-email')
    @HttpCode(HttpStatus.CREATED)
    async verifyEmailAndComplete(@Body() dto: SellerVerifyEmailOtpDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.verifyEmailAndComplete(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/signup/resend-mobile-otp
     * Resend OTP to mobile number
     */
    @Post('signup/resend-mobile-otp')
    @HttpCode(HttpStatus.OK)
    async resendMobileOtp(@Body() dto: SellerResendMobileOtpDto) {
        return this.sellerAuthService.resendMobileOtp(dto.mobile);
    }

    /**
     * POST /partners/ecommerce/auth/signup/resend-email-otp
     * Resend OTP to email address
     */
    @Post('signup/resend-email-otp')
    @HttpCode(HttpStatus.OK)
    async resendEmailOtp(@Body() dto: SellerAddEmailDto) {
        return this.sellerAuthService.resendEmailOtp(dto.mobile, dto.email);
    }

    // ========================================
    // LOGIN ENDPOINTS
    // ========================================

    /**
     * POST /partners/ecommerce/auth/login
     * Login with email or mobile + password
     */
    @Post('login')
    @HttpCode(HttpStatus.OK)
    async loginWithPassword(@Body() dto: SellerLoginDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.loginWithPassword(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/login/get-code
     * Request login OTP to email or mobile
     */
    @Post('login/get-code')
    @HttpCode(HttpStatus.OK)
    async sendLoginCode(@Body() dto: SellerLoginGetCodeDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.sendLoginCode(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/login/verify-code
     * Verify login OTP and complete login
     */
    @Post('login/verify-code')
    @HttpCode(HttpStatus.OK)
    async verifyLoginCode(@Body() dto: SellerLoginVerifyCodeDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.verifyLoginCode(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/login/resend-code
     * Resend login OTP to email or mobile
     */
    @Post('login/resend-code')
    @HttpCode(HttpStatus.OK)
    async resendLoginCode(@Body() dto: SellerLoginGetCodeDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.resendLoginCode(dto, ipAddress, deviceInfo);
    }

    // ========================================
    // FORGOT PASSWORD ENDPOINTS
    // ========================================

    /**
     * POST /partners/ecommerce/auth/forgot-password/request
     * Request password reset OTP to registered email or mobile
     */
    @Post('forgot-password/request')
    @HttpCode(HttpStatus.OK)
    async requestPasswordReset(@Body() dto: SellerForgotPasswordRequestDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.requestPasswordReset(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/forgot-password/verify-otp
     * Verify OTP code for password reset
     */
    @Post('forgot-password/verify-otp')
    @HttpCode(HttpStatus.OK)
    async verifyPasswordResetOtp(@Body() dto: SellerForgotPasswordVerifyOtpDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.verifyPasswordResetOtp(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/forgot-password/reset
     * Reset password with new password
     */
    @Post('forgot-password/reset')
    @HttpCode(HttpStatus.OK)
    async resetPassword(@Body() dto: SellerResetPasswordDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.resetPassword(dto, ipAddress, deviceInfo);
    }

    /**
     * POST /partners/ecommerce/auth/forgot-password/resend-otp
     * Resend password reset OTP to email or mobile
     */
    @Post('forgot-password/resend-otp')
    @HttpCode(HttpStatus.OK)
    async resendPasswordResetOtp(@Body() dto: SellerForgotPasswordResendOtpDto, @Req() req: Request) {
        const ipAddress = this.getClientIp(req);
        const deviceInfo = this.getDeviceInfo(req);
        return this.sellerAuthService.resendPasswordResetOtp(dto, ipAddress, deviceInfo);
    }

    /**
     * Extract client IP address from request
     */
    private getClientIp(req: Request): string {
        const forwarded = req.headers['x-forwarded-for'];
        if (typeof forwarded === 'string') {
            return forwarded.split(',')[0].trim();
        }
        return req.ip || req.socket?.remoteAddress || 'unknown';
    }

    /**
     * Extract device info from request headers
     */
    private getDeviceInfo(req: Request): Record<string, any> {
        return {
            userAgent: req.headers['user-agent'] || 'unknown',
            acceptLanguage: req.headers['accept-language'] || 'unknown',
            origin: req.headers['origin'] || 'unknown',
            referer: req.headers['referer'] || 'unknown',
        };
    }
}
