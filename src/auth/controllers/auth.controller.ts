import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Get,
  UseGuards,
  Request,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from '../services/auth.service';
import { SocialAuthService } from '../services/social-auth.service';
import { SocialGoogleDto } from '../dto/social-google.dto';
import { SocialFacebookDto } from '../dto/social-facebook.dto';
import { SocialAppleDto } from '../dto/social-apple.dto';
import { GoogleAuthGuard } from '../guards/google-auth.guard';
import { FacebookAuthGuard } from '../guards/facebook-auth.guard';
import { SignupMobileDto } from '../dto/signup-mobile.dto';
import { VerifyOtpDto } from '../dto/verify-otp.dto';
import { SetPasswordDto } from '../dto/set-password.dto';
import { ResendOtpDto } from '../dto/resend-otp.dto';
import { LoginDto } from '../dto/login.dto';
import { LoginGetCodeDto } from '../dto/login-get-code.dto';
import { LoginVerifyCodeDto } from '../dto/login-verify-code.dto';
import { LoginResendCodeDto } from '../dto/login-resend-code.dto';
import { ForgotPasswordRequestDto } from '../dto/forgot-password-request.dto';
import { ForgotPasswordVerifyOtpDto } from '../dto/forgot-password-verify-otp.dto';
import { ForgotPasswordResendDto } from '../dto/forgot-password-resend.dto';
import { ResetPasswordDto } from '../dto/reset-password.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

/**
 * Authentication Controller
 * Handles all authentication-related endpoints
 */
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private socialAuthService: SocialAuthService,
  ) { }

  /**
   * POST /auth/signup/mobile
   * Step 1: Initiate signup with mobile number
   * Sends OTP to the provided mobile number
   */
  @Post('signup/mobile')
  @HttpCode(HttpStatus.OK)
  async initiateSignup(@Body() dto: SignupMobileDto) {
    return this.authService.initiateSignup(dto);
  }

  /**
   * POST /auth/signup/verify-otp
   * Step 2: Verify OTP code
   */
  @Post('signup/verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  /**
   * POST /auth/signup/set-password
   * Step 3: Set password and complete registration
   */
  @Post('signup/set-password')
  @HttpCode(HttpStatus.CREATED)
  async setPassword(@Body() dto: SetPasswordDto) {
    return this.authService.setPassword(dto);
  }

  /**
   * POST /auth/signup/resend-otp
   * Resend OTP to mobile number
   */
  @Post('signup/resend-otp')
  @HttpCode(HttpStatus.OK)
  async resendOtp(@Body() dto: ResendOtpDto) {
    return this.authService.resendOtp(dto.mobile);
  }

  /**
   * GET /auth/profile
   * Get current user profile (protected route example)
   */
  @Get('profile')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Request() req) {
    return {
      user: req.user,
    };
  }

  /**
   * GET /auth/sms-status
   * Get SMS service status (for debugging)
   */
  @Get('sms-status')
  async getSmsStatus() {
    const smsService = this.authService['smsService']; // Access via authService
    return {
      sms: smsService.getServiceInfo(),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * POST /auth/login
   * Standard login with email or mobile + password
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async loginWithPassword(@Body() dto: LoginDto) {
    return this.authService.loginWithPassword(dto.identifier, dto.password);
  }

  /**
   * POST /auth/login/get-code
   * Send one-time code to registered email or mobile
   */
  @Post('login/get-code')
  @HttpCode(HttpStatus.OK)
  async sendLoginCode(@Body() dto: LoginGetCodeDto) {
    return this.authService.sendLoginCode(dto.identifier);
  }

  /**
   * POST /auth/login/verify-code
   * Verify code and login
   */
  @Post('login/verify-code')
  @HttpCode(HttpStatus.OK)
  async verifyLoginCode(@Body() dto: LoginVerifyCodeDto) {
    return this.authService.verifyLoginCode(dto.identifier, dto.code);
  }

  /**
   * POST /auth/login/resend-code
   * Resend login OTP to email or mobile
   */
  @Post('login/resend-code')
  @HttpCode(HttpStatus.OK)
  async resendLoginCode(@Body() dto: LoginResendCodeDto) {
    return this.authService.resendLoginCode(dto.identifier);
  }

  /**
   * POST /auth/forgot-password/request
   * Request password reset OTP to registered email or mobile
   */
  @Post('forgot-password/request')
  @HttpCode(HttpStatus.OK)
  async requestPasswordReset(@Body() dto: ForgotPasswordRequestDto) {
    return this.authService.requestPasswordReset(dto.identifier);
  }

  /**
   * POST /auth/forgot-password/verify-otp
   * Verify OTP code for password reset
   */
  @Post('forgot-password/verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyResetOtp(@Body() dto: ForgotPasswordVerifyOtpDto) {
    return this.authService.verifyResetOtp(dto.identifier, dto.code);
  }

  /**
   * POST /auth/forgot-password/reset
   * Reset password with new password
   */
  @Post('forgot-password/reset')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(
      dto.identifier,
      dto.newPassword,
      dto.confirmPassword,
    );
  }

  /**
   * POST /auth/forgot-password/resend-otp
   * Resend OTP for password reset
   */
  @Post('forgot-password/resend-otp')
  @HttpCode(HttpStatus.OK)
  async resendPasswordResetOtp(@Body() dto: ForgotPasswordResendDto) {
    return this.authService.resendPasswordResetOtp(dto.identifier);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Social Authentication — Approach B: Token Exchange (Web SPA + Mobile)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * POST /auth/social/google
   * Token exchange — frontend sends the Google id_token obtained from Google Sign-In SDK.
   * Backend verifies it with Google's servers and issues a Portal JWT.
   *
   * Web:    google.accounts.id callback → response.credential (id_token)
   * Mobile: @react-native-google-signin → GoogleSignin.signIn() → idToken
   */
  @Post('social/google')
  @HttpCode(HttpStatus.OK)
  async googleTokenExchange(@Body() dto: SocialGoogleDto) {
    return this.socialAuthService.googleTokenExchange(dto.idToken);
  }

  /**
   * POST /auth/social/facebook
   * Token exchange — classic Graph accessToken and/or Limited Login OIDC JWT.
   *
   * Classic:  { accessToken } — Graph validation (Android / web)
   * Limited:  { authenticationToken, nonce } — OIDC JWKS (iOS without ATT)
   */
  @Post('social/facebook')
  @HttpCode(HttpStatus.OK)
  async facebookTokenExchange(@Body() dto: SocialFacebookDto) {
    return this.socialAuthService.facebookTokenExchange(dto);
  }

  /**
   * POST /auth/social/apple
   * Token exchange — mobile sends the Apple identityToken from Sign in with Apple.
   * Backend verifies it via Apple JWKS and issues a Portal JWT.
   *
   * Mobile: sign_in_with_apple → identityToken (+ optional email/fullName on first auth)
   */
  @Post('social/apple')
  @HttpCode(HttpStatus.OK)
  async appleTokenExchange(@Body() dto: SocialAppleDto) {
    return this.socialAuthService.appleTokenExchange(dto);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Social Authentication — Approach A: Server-side Redirect (Web)
  // ─────────────────────────────────────────────────────────────────────────

  /**
   * GET /auth/google
   * Initiates the Google OAuth2 redirect flow.
   * Passport (GoogleAuthGuard) intercepts this and redirects the browser to
   * Google's consent page. The method body never executes.
   *
   * Configure in Google Cloud Console:
   *   Authorized redirect URI: GOOGLE_CALLBACK_URL (e.g. http://localhost:3000/auth/google/callback)
   */
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  async googleRedirect(): Promise<void> {
    // Passport handles the redirect — this body is never reached
  }

  /**
   * GET /auth/google/callback
   * Google redirects here after the user approves/denies access.
   * Passport verifies the code, populates req.user via GoogleStrategy.validate(),
   * then we issue a Portal JWT and redirect the browser to the frontend.
   *
   * Frontend receives: ?token=<jwt>&isNewUser=<true|false>
   */
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Request() req, @Res() res: Response): Promise<void> {
    const result = await this.socialAuthService.handleGoogleCallback(req.user);
    const redirectUrl = new URL(process.env.FRONTEND_SOCIAL_AUTH_REDIRECT_URL ?? 'http://localhost:3001/auth/social/callback');
    redirectUrl.searchParams.set('token', result.token);
    redirectUrl.searchParams.set('isNewUser', String(result.isNewUser));
    res.redirect(redirectUrl.toString());
  }

  /**
   * GET /auth/facebook
   * Initiates the Facebook OAuth2 redirect flow.
   * Passport (FacebookAuthGuard) intercepts this and redirects the browser to
   * Facebook's consent page. The method body never executes.
   *
   * Configure in Facebook Developer Console:
   *   Valid OAuth Redirect URI: FACEBOOK_CALLBACK_URL (e.g. http://localhost:3000/auth/facebook/callback)
   */
  @Get('facebook')
  @UseGuards(FacebookAuthGuard)
  async facebookRedirect(): Promise<void> {
    // Passport handles the redirect — this body is never reached
  }

  /**
   * GET /auth/facebook/callback
   * Facebook redirects here after the user approves/denies access.
   * Passport verifies the code, populates req.user via FacebookStrategy.validate(),
   * then we issue a Portal JWT and redirect the browser to the frontend.
   *
   * Frontend receives: ?token=<jwt>&isNewUser=<true|false>
   */
  @Get('facebook/callback')
  @UseGuards(FacebookAuthGuard)
  async facebookCallback(@Request() req, @Res() res: Response): Promise<void> {
    const result = await this.socialAuthService.handleFacebookCallback(req.user);
    const redirectUrl = new URL(process.env.FRONTEND_SOCIAL_AUTH_REDIRECT_URL ?? 'http://localhost:3001/auth/social/callback');
    redirectUrl.searchParams.set('token', result.token);
    redirectUrl.searchParams.set('isNewUser', String(result.isNewUser));
    res.redirect(redirectUrl.toString());
  }
}
