import {
    Injectable,
    ConflictException,
    BadRequestException,
    Logger,
    UnauthorizedException,
    NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { SellerOtpService } from './seller-otp.service';
import { SellerEmailService } from './seller-email.service';
import { SellerVerificationService } from './seller-verification.service';
import { PartnerIdGeneratorService } from './partner-id-generator.service';
import { SellerPasswordService } from './seller-password.service';
import { SellerSmsService } from './seller-sms.service';
import { SellerEmailSenderService } from './seller-email-sender.service';
import { StoreDetailsService } from '../../../partner-registration/ecommerce/store-details/services/store-details.service';
import { BusinessDetailsService } from '../../../partner-registration/ecommerce/business-details/services/business-details.service';
import { BankDetailsService } from '../../../partner-registration/ecommerce/bank-details/services/bank-details.service';
import { AddressDetailsService } from '../../../partner-registration/ecommerce/seller-address-details/services/address-details.service';
import { SellerSignupInitiateDto } from '../dto/seller-signup-initiate.dto';
import { SellerVerifyMobileOtpDto } from '../dto/seller-verify-mobile-otp.dto';
import { SellerAddEmailDto, SellerVerifyEmailOtpDto } from '../dto/seller-email.dto';
import { SellerLoginDto, SellerLoginGetCodeDto, SellerLoginVerifyCodeDto } from '../dto/seller-login.dto';
import {
    SellerForgotPasswordRequestDto,
    SellerForgotPasswordVerifyOtpDto,
    SellerResetPasswordDto,
    SellerForgotPasswordResendOtpDto,
} from '../dto/seller-forgot-password.dto';

/**
 * Main Seller Authentication Service
 * Handles the 4-step signup flow and login for ecommerce partners
 * 
 * Signup Flow:
 * Step 1: initiateSignup - Mobile + Password + Terms → Send mobile OTP
 * Step 2: verifyMobileOtp - Verify mobile OTP
 * Step 3: addEmail - Add email → Send email OTP
 * Step 4: verifyEmailAndComplete - Verify email OTP → Create account
 * 
 * Login Methods:
 * - Password login (email or mobile + password)
 * - OTP login (email or mobile + 6-digit code)
 */
@Injectable()
export class SellerAuthService {
    private readonly logger = new Logger(SellerAuthService.name);

    constructor(
        private prisma: PrismaService,
        private jwtService: JwtService,
        private sellerOtpService: SellerOtpService,
        private sellerEmailService: SellerEmailService,
        private sellerVerificationService: SellerVerificationService,
        private partnerIdGenerator: PartnerIdGeneratorService,
        private sellerPasswordService: SellerPasswordService,
        private sellerSmsService: SellerSmsService,
        private sellerEmailSenderService: SellerEmailSenderService,
        private storeDetailsService: StoreDetailsService,
        private businessDetailsService: BusinessDetailsService,
        private bankDetailsService: BankDetailsService,
        private addressDetailsService: AddressDetailsService,
        @InjectQueue('seller-account-deletion') private sellerDeletionQueue: Queue,
    ) { }

    /**
     * Step 1: Initiate signup with mobile number, password, and terms acceptance
     * Validates inputs and sends OTP to mobile
     */
    async initiateSignup(dto: SellerSignupInitiateDto, ipAddress?: string, deviceInfo?: Record<string, any>) {
        const { mobile, password, confirmPassword, termsAccepted } = dto;

        // Validate terms accepted
        if (!termsAccepted) {
            throw new BadRequestException('Please agree to terms to sign up');
        }

        // Validate passwords match
        if (password !== confirmPassword) {
            throw new BadRequestException('Password does not match');
        }

        // Validate password strength
        const validation = this.sellerPasswordService.validatePasswordStrength(password);
        if (!validation.isValid) {
            throw new BadRequestException(validation.errors.join(', '));
        }

        // Check if mobile is already registered as a seller
        const existingSeller = await this.prisma.sellerAccount.findUnique({
            where: { mobile },
        });

        if (existingSeller) {
            throw new ConflictException('Unable to register this number');
        }

        // Store password hash temporarily in session/cache for Step 4
        // For now, we'll re-require it or store in a pending registration table
        // Using a simpler approach: store temporarily with OTP

        // Generate and send OTP
        const otpResult = await this.sellerOtpService.createMobileOtp(mobile, 'SIGNUP');

        // Store password hash for later use (encrypted with mobile as key)
        const { hash, salt } = await this.sellerPasswordService.hashPassword(password);

        // Store in a temporary signup session
        await this.storeSignupSession(mobile, hash, salt, termsAccepted);

        this.logger.log(`Seller signup initiated for mobile ${mobile}`);

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                mobile,
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
                nextStep: 'verify-mobile-otp',
            };
        }

        return {
            message: 'OTP sent successfully to your mobile number',
            mobile,
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
            nextStep: 'verify-mobile-otp',
        };
    }

    /**
     * Step 2: Verify mobile OTP
     */
    async verifyMobileOtp(dto: SellerVerifyMobileOtpDto, ipAddress?: string, deviceInfo?: Record<string, any>) {
        const { mobile, code } = dto;

        // Verify the signup session exists
        const session = await this.getSignupSession(mobile);
        if (!session) {
            throw new BadRequestException('Please start signup process first');
        }

        // Verify OTP
        await this.sellerOtpService.verifyMobileOtp(mobile, code, 'SIGNUP');

        this.logger.log(`Mobile OTP verified for seller ${mobile}`);

        return {
            message: 'Mobile verified successfully',
            mobile,
            nextStep: 'add-email',
        };
    }

    /**
     * Step 3: Add email address
     * Sends OTP to the provided email
     */
    async addEmail(dto: SellerAddEmailDto, ipAddress?: string, deviceInfo?: Record<string, any>) {
        const { mobile, email } = dto;

        // Verify mobile was verified
        const hasMobileVerified = await this.sellerOtpService.hasVerifiedMobileOtp(mobile, 'SIGNUP');
        if (!hasMobileVerified) {
            throw new BadRequestException('Please verify your mobile number first');
        }

        // Verify the signup session exists
        const session = await this.getSignupSession(mobile);
        if (!session) {
            throw new BadRequestException('Please start signup process first');
        }

        // Send email OTP
        const otpResult = await this.sellerEmailService.sendEmailOtp(email, mobile, 'SIGNUP');

        // Update session with email
        await this.updateSignupSessionEmail(mobile, email);

        this.logger.log(`Email OTP sent to ${email} for seller ${mobile}`);

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                email,
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
                nextStep: 'verify-email-otp',
            };
        }

        return {
            message: 'OTP sent successfully to your email address',
            email,
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
            nextStep: 'verify-email-otp',
        };
    }

    /**
     * Step 4: Verify email OTP and complete registration
     * Creates the seller account in the database
     */
    async verifyEmailAndComplete(
        dto: SellerVerifyEmailOtpDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { mobile, email, code } = dto;

        // Verify mobile was verified
        const hasMobileVerified = await this.sellerOtpService.hasVerifiedMobileOtp(mobile, 'SIGNUP');
        if (!hasMobileVerified) {
            throw new BadRequestException('Please verify your mobile number first');
        }

        // Verify the signup session exists
        const session = await this.getSignupSession(mobile);
        if (!session) {
            throw new BadRequestException('Please start signup process first');
        }

        // Verify session email matches
        if (session.email !== email) {
            throw new BadRequestException('Email does not match the one provided');
        }

        // Verify email OTP
        await this.sellerEmailService.verifyEmailOtp(email, code, 'SIGNUP');

        // Generate unique partner ID
        const partnerId = this.partnerIdGenerator.generatePartnerId(
            process.env.DEFAULT_COUNTRY_CODE || 'LK',
            'EC', // Ecommerce service code
        );

        // Create seller account
        const seller = await this.prisma.sellerAccount.create({
            data: {
                partnerId,
                mobile,
                email,
                mobileVerified: true,
                emailVerified: true,
                passwordHash: session.passwordHash,
                salt: session.salt,
                termsAccepted: true,
                termsAcceptedAt: new Date(),
                status: 'ACTIVE',
                authMethod: 'PASSWORD',
                isRegistrationComplete: false, // Will be true after business details
            },
        });

        // Initialize empty store for the seller
        const store = await this.storeDetailsService.initializeStore(seller.id, partnerId);

        // Initialize business details in DISABLED state (will be activated when store is submitted)
        await this.businessDetailsService.createBusinessDetailsDisabled(
            seller.id,
            partnerId,
            store.storeId
        );

        // Initialize bank details in DISABLED state (will be activated when business details is submitted)
        await this.bankDetailsService.createBankDetailsDisabled(
            seller.id,
            partnerId,
            store.storeId
        );

        // Initialize address details in DISABLED state (will be activated when bank details is submitted)
        await this.addressDetailsService.createAddressDetailsDisabled(
            seller.id,
            partnerId,
            store.storeId
        );

        // Log successful verification
        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            'SMS_OTP',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            'EMAIL_OTP',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        // Clean up OTPs and session
        await this.sellerOtpService.cleanupOtps(mobile, 'SIGNUP');
        await this.sellerEmailService.cleanupOtps(email, 'SIGNUP');
        await this.deleteSignupSession(mobile);

        // Generate JWT token
        const token = this.generateToken(seller.id, seller.partnerId, seller.mobile);

        this.logger.log(`Seller registration completed: ${partnerId}`);

        return {
            message: 'Registration completed successfully',
            seller: {
                id: seller.partnerId,
                mobile: seller.mobile,
                email: seller.email,
                mobileVerified: seller.mobileVerified,
                emailVerified: seller.emailVerified,
                isRegistrationComplete: seller.isRegistrationComplete,
                createdAt: seller.createdAt,
            },
            token,
            nextStep: 'complete-business-profile',
        };
    }

    /**
     * Resend mobile OTP
     */
    async resendMobileOtp(mobile: string) {
        // Verify the signup session exists
        const session = await this.getSignupSession(mobile);
        if (!session) {
            throw new BadRequestException('Please start signup process first');
        }

        const otpResult = await this.sellerOtpService.createMobileOtp(mobile, 'SIGNUP');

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
     * Resend email OTP
     */
    async resendEmailOtp(mobile: string, email: string) {
        // Verify mobile was verified
        const hasMobileVerified = await this.sellerOtpService.hasVerifiedMobileOtp(mobile, 'SIGNUP');
        if (!hasMobileVerified) {
            throw new BadRequestException('Please verify your mobile number first');
        }

        // Verify the signup session exists
        const session = await this.getSignupSession(mobile);
        if (!session) {
            throw new BadRequestException('Please start signup process first');
        }

        const otpResult = await this.sellerEmailService.sendEmailOtp(email, mobile, 'SIGNUP');

        // Handle case where OTP was already sent recently
        if (otpResult.alreadySent) {
            return {
                message: 'OTP has already been sent recently',
                email,
                expiresAt: otpResult.expiresAt,
                resendCooldown: otpResult.remainingSeconds,
            };
        }

        return {
            message: 'OTP resent successfully to your email',
            email,
            expiresAt: otpResult.expiresAt,
            resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    // ========================================
    // LOGIN METHODS
    // ========================================

    /**
     * Login with email or mobile + password
     * @param dto - SellerLoginDto containing identifier and password
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async loginWithPassword(
        dto: SellerLoginDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier, password } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new UnauthorizedException('Incorrect email, phone or password');
        }

        // Check account status — allow PENDING_DELETION for auto-recovery
        if (seller.status === 'DELETED' || seller.isAnonymized) {
            throw new UnauthorizedException('This account no longer exists');
        }
        if (seller.status === 'SUSPENDED') {
            throw new UnauthorizedException('Your account has been suspended. Contact support.');
        }
        if (seller.status !== 'ACTIVE' && seller.status !== 'PENDING_DELETION') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        // Verify password
        const isPasswordValid = await this.sellerPasswordService.comparePassword(
            password,
            seller.passwordHash,
        );

        if (!isPasswordValid) {
            // Log failed attempt
            await this.sellerVerificationService.logVerificationAttempt(
                seller.id,
                'PASSWORD',
                'FAILED',
                { ipAddress, deviceInfo, failureReason: 'Invalid password' },
            );

            throw new UnauthorizedException('Incorrect email, phone or password');
        }

        // Auto-recover if login happens within the 7-day deletion window
        let accountRecovered = false;
        if (seller.status === 'PENDING_DELETION') {
            // Cancel the scheduled Bull job before updating DB
            const job = await this.sellerDeletionQueue.getJob(`seller-deletion-${seller.id}`);
            if (job) await job.remove();

            await this.prisma.$transaction([
                this.prisma.sellerAccount.update({
                    where: { id: seller.id },
                    data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
                }),
                this.prisma.sellerDeletionRequest.updateMany({
                    where: { sellerId: seller.id, status: 'PENDING_DELETION' },
                    data: { status: 'RECOVERED', recoveredAt: new Date() },
                }),
            ]);
            accountRecovered = true;
            this.logger.log(`Seller ${seller.partnerId} recovered from pending deletion via login`);
        }

        // Update last login
        await this.prisma.sellerAccount.update({
            where: { id: seller.id },
            data: { lastLoginAt: new Date() },
        });

        // Log successful login
        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            'PASSWORD',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        // Generate JWT token
        const token = this.generateToken(seller.id, seller.partnerId, seller.mobile);

        this.logger.log(`Seller logged in successfully: ${seller.partnerId}`);

        return {
            message: accountRecovered ? 'Welcome back! Your account deletion has been cancelled.' : 'Login successful',
            accountRecovered,
            seller: {
                id: seller.partnerId,
                mobile: seller.mobile,
                email: seller.email,
                mobileVerified: seller.mobileVerified,
                emailVerified: seller.emailVerified,
                isRegistrationComplete: seller.isRegistrationComplete,
            },
            token,
        };
    }

    /**
     * Send login OTP to email or mobile
     * @param dto - SellerLoginGetCodeDto containing identifier
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async sendLoginCode(
        dto: SellerLoginGetCodeDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        // Check account status — allow PENDING_DELETION so seller can log in and recover
        if (seller.status === 'DELETED' || seller.isAnonymized) {
            throw new UnauthorizedException('This account no longer exists');
        }
        if (seller.status === 'SUSPENDED') {
            throw new UnauthorizedException('Your account has been suspended. Contact support.');
        }
        if (seller.status !== 'ACTIVE' && seller.status !== 'PENDING_DELETION') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        if (isMobile) {
            // Send mobile OTP
            const otpResult = await this.sellerOtpService.createMobileOtp(identifier, 'LOGIN', seller.id);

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
                resendCooldown: parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
            };
        }

        // Send email OTP
        const OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);
        const OTP_EXPIRES_IN_SECONDS = parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10);

        // Check for recent OTP (cooldown)
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                purpose: 'LOGIN',
                createdAt: { gte: new Date(Date.now() - OTP_RESEND_COOLDOWN * 1000) },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (recentOtp) {
            const remainingSeconds = Math.ceil(
                (OTP_RESEND_COOLDOWN * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
            );

            return {
                message: 'OTP has already been sent recently',
                identifier,
                expiresAt: recentOtp.expiresAt,
                resendCooldown: remainingSeconds,
            };
        }

        // Generate OTP
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to SellerOtp table
        await this.prisma.sellerOtp.create({
            data: {
                identifier,
                code,
                expiresAt,
                purpose: 'LOGIN',
                sellerId: seller.id,
            },
        });

        // Send email
        const sent = await this.sellerEmailSenderService.sendOtpEmail(identifier, code);

        this.logger.log(`Login OTP sent to email ${identifier} for seller ${seller.partnerId}`);

        return {
            message: sent ? 'OTP sent to your email address' : 'OTP generated (delivery may have failed)',
            identifier,
            expiresAt,
            resendCooldown: OTP_RESEND_COOLDOWN,
        };
    }

    /**
     * Resend login OTP to email or mobile
     * @param dto - SellerLoginGetCodeDto containing identifier
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async resendLoginCode(
        dto: SellerLoginGetCodeDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);
        const OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);
        const OTP_EXPIRES_IN_SECONDS = parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        // Check if account is active
        if (seller.status !== 'ACTIVE') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        // Check cooldown
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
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

        if (isMobile) {
            // Resend mobile OTP
            const result = await this.sellerOtpService.createMobileOtp(identifier, 'LOGIN', seller.id);

            // Handle case where OTP was already sent recently
            if (result.alreadySent) {
                return {
                    message: 'OTP has already been sent recently',
                    identifier,
                    expiresAt: result.expiresAt,
                    resendCooldown: result.remainingSeconds,
                };
            }

            this.logger.log(`Login OTP resent to mobile ${identifier} for seller ${seller.partnerId}`);

            return {
                message: 'OTP resent to your mobile number',
                identifier,
                expiresAt: result.expiresAt,
                resendCooldown: OTP_RESEND_COOLDOWN,
            };
        }

        // Resend email OTP
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to SellerOtp table
        await this.prisma.sellerOtp.create({
            data: {
                identifier,
                code,
                expiresAt,
                purpose: 'LOGIN',
                sellerId: seller.id,
            },
        });

        // Send email
        const sent = await this.sellerEmailSenderService.sendOtpEmail(identifier, code);

        this.logger.log(`Login OTP resent to email ${identifier} for seller ${seller.partnerId}`);

        return {
            message: sent ? 'OTP resent to your email address' : 'OTP generated (delivery may have failed)',
            identifier,
            expiresAt,
            resendCooldown: OTP_RESEND_COOLDOWN,
        };
    }

    /**
     * Verify login OTP and return token
     * @param dto - SellerLoginVerifyCodeDto containing identifier and code
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async verifyLoginCode(
        dto: SellerLoginVerifyCodeDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier, code } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Please enter a valid email or phone');
        }

        // Check account status — allow PENDING_DELETION for auto-recovery
        if (seller.status === 'DELETED' || seller.isAnonymized) {
            throw new UnauthorizedException('This account no longer exists');
        }
        if (seller.status === 'SUSPENDED') {
            throw new UnauthorizedException('Your account has been suspended. Contact support.');
        }
        if (seller.status !== 'ACTIVE' && seller.status !== 'PENDING_DELETION') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        // Verify OTP from SellerOtp table
        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                code,
                purpose: 'LOGIN',
                verified: false,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            // Log failed attempt
            await this.sellerVerificationService.logVerificationAttempt(
                seller.id,
                isMobile ? 'SMS_OTP' : 'EMAIL_OTP',
                'FAILED',
                { ipAddress, deviceInfo, failureReason: 'Invalid OTP code' },
            );

            throw new BadRequestException('The code you entered is incorrect');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code has expired. Please request a new one.');
        }

        // Mark OTP as verified
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        // Cleanup OTPs for this identifier
        await this.prisma.sellerOtp.deleteMany({
            where: { identifier, purpose: 'LOGIN' },
        });

        // Auto-recover if login happens within the 7-day deletion window
        let accountRecovered = false;
        if (seller.status === 'PENDING_DELETION') {
            const job = await this.sellerDeletionQueue.getJob(`seller-deletion-${seller.id}`);
            if (job) await job.remove();

            await this.prisma.$transaction([
                this.prisma.sellerAccount.update({
                    where: { id: seller.id },
                    data: { status: 'ACTIVE', pendingDeletionAt: null, scheduledDeletionAt: null },
                }),
                this.prisma.sellerDeletionRequest.updateMany({
                    where: { sellerId: seller.id, status: 'PENDING_DELETION' },
                    data: { status: 'RECOVERED', recoveredAt: new Date() },
                }),
            ]);
            accountRecovered = true;
            this.logger.log(`Seller ${seller.partnerId} recovered from pending deletion via OTP login`);
        }

        // Update last login
        await this.prisma.sellerAccount.update({
            where: { id: seller.id },
            data: { lastLoginAt: new Date() },
        });

        // Log successful login
        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            isMobile ? 'SMS_OTP' : 'EMAIL_OTP',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        const token = this.generateToken(seller.id, seller.partnerId, seller.mobile);

        this.logger.log(`Seller logged in via OTP: ${seller.partnerId}`);

        return {
            message: accountRecovered ? 'Welcome back! Your account deletion has been cancelled.' : 'Login successful',
            accountRecovered,
            seller: {
                id: seller.partnerId,
                mobile: seller.mobile,
                email: seller.email,
                mobileVerified: seller.mobileVerified,
                emailVerified: seller.emailVerified,
                isRegistrationComplete: seller.isRegistrationComplete,
            },
            token,
        };
    }

    // ========================================
    // FORGOT PASSWORD METHODS
    // ========================================

    /**
     * Forgot Password: Step 1 - Request OTP to registered email or mobile
     * @param dto - SellerForgotPasswordRequestDto containing identifier
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async requestPasswordReset(
        dto: SellerForgotPasswordRequestDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);
        const OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);
        const OTP_EXPIRES_IN_SECONDS = parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Incorrect email or phone');
        }

        // Check if account is active
        if (seller.status !== 'ACTIVE') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        if (isMobile) {
            // Send mobile OTP for password reset
            const otpResult = await this.sellerOtpService.createMobileOtp(identifier, 'PASSWORD_RESET', seller.id);

            this.logger.log(`Password reset OTP sent to mobile ${identifier} for seller ${seller.partnerId}`);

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
                resendCooldown: OTP_RESEND_COOLDOWN,
            };
        }

        // For email - check cooldown
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                purpose: 'PASSWORD_RESET',
                createdAt: { gte: new Date(Date.now() - OTP_RESEND_COOLDOWN * 1000) },
            },
            orderBy: { createdAt: 'desc' },
        });

        if (recentOtp) {
            const remainingSeconds = Math.ceil(
                (OTP_RESEND_COOLDOWN * 1000 - (Date.now() - recentOtp.createdAt.getTime())) / 1000,
            );

            return {
                message: 'OTP has already been sent recently',
                identifier,
                expiresAt: recentOtp.expiresAt,
                resendCooldown: remainingSeconds,
            };
        }

        // Generate OTP for email
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to SellerOtp table
        await this.prisma.sellerOtp.create({
            data: {
                identifier,
                code,
                expiresAt,
                purpose: 'PASSWORD_RESET',
                sellerId: seller.id,
            },
        });

        // Send email
        const sent = await this.sellerEmailSenderService.sendOtpEmail(identifier, code);

        this.logger.log(`Password reset OTP sent to email ${identifier} for seller ${seller.partnerId}`);

        return {
            message: sent ? 'OTP sent to your email address' : 'OTP generated (delivery may have failed)',
            identifier,
            expiresAt,
            resendCooldown: OTP_RESEND_COOLDOWN,
        };
    }

    /**
     * Forgot Password: Step 2 - Verify OTP code
     * @param dto - SellerForgotPasswordVerifyOtpDto containing identifier and code
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async verifyPasswordResetOtp(
        dto: SellerForgotPasswordVerifyOtpDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier, code } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Incorrect email or phone');
        }

        // Verify OTP from SellerOtp table
        const otp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                code,
                purpose: 'PASSWORD_RESET',
                verified: false,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!otp) {
            // Log failed attempt
            await this.sellerVerificationService.logVerificationAttempt(
                seller.id,
                isMobile ? 'SMS_OTP' : 'EMAIL_OTP',
                'FAILED',
                { ipAddress, deviceInfo, failureReason: 'Invalid OTP code for password reset' },
            );

            throw new BadRequestException('The code you entered is incorrect');
        }

        if (new Date() > otp.expiresAt) {
            throw new BadRequestException('The code has expired. Please request a new one.');
        }

        // Mark OTP as verified (but don't delete yet - needed for reset step)
        await this.prisma.sellerOtp.update({
            where: { id: otp.id },
            data: { verified: true },
        });

        // Log successful verification
        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            isMobile ? 'SMS_OTP' : 'EMAIL_OTP',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        this.logger.log(`Password reset OTP verified for seller ${seller.partnerId}`);

        return {
            message: 'OTP verified successfully. You may now reset your password.',
            identifier,
        };
    }

    /**
     * Forgot Password: Step 3 - Reset password with new password
     * @param dto - SellerResetPasswordDto containing identifier and new password
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async resetPassword(
        dto: SellerResetPasswordDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier, newPassword, confirmPassword } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);

        // Verify passwords match
        if (newPassword !== confirmPassword) {
            throw new BadRequestException('Password does not match');
        }

        // Validate password strength
        const validation = this.sellerPasswordService.validatePasswordStrength(newPassword);
        if (!validation.isValid) {
            throw new BadRequestException(validation.errors.join(', '));
        }

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Incorrect email or phone');
        }

        // Check if new password is same as old password
        const isSamePassword = await this.sellerPasswordService.comparePassword(
            newPassword,
            seller.passwordHash,
        );
        if (isSamePassword) {
            throw new ConflictException('Use a different new password');
        }

        // Check if OTP was verified
        const verifiedOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                purpose: 'PASSWORD_RESET',
                verified: true,
            },
            orderBy: { createdAt: 'desc' },
        });

        if (!verifiedOtp) {
            throw new BadRequestException('Please verify OTP first');
        }

        // Hash new password
        const { hash, salt } = await this.sellerPasswordService.hashPassword(newPassword);

        // Update seller password and reset security fields
        await this.prisma.sellerAccount.update({
            where: { id: seller.id },
            data: {
                passwordHash: hash,
                salt,
                lastPasswordChangeAt: new Date(),
            },
        });

        // Cleanup OTPs for this identifier
        await this.prisma.sellerOtp.deleteMany({
            where: { identifier, purpose: 'PASSWORD_RESET' },
        });

        // Log successful password reset
        await this.sellerVerificationService.logVerificationAttempt(
            seller.id,
            'PASSWORD',
            'SUCCESS',
            { ipAddress, deviceInfo },
        );

        this.logger.log(`Password reset successfully for seller ${seller.partnerId}`);

        return {
            message: 'Password reset successfully',
            seller: {
                id: seller.partnerId,
                mobile: seller.mobile,
                email: seller.email,
            },
        };
    }

    /**
     * Forgot Password: Resend OTP to email or mobile
     * @param dto - SellerForgotPasswordResendOtpDto containing identifier
     * @param ipAddress - Client IP address for logging
     * @param deviceInfo - Device information for logging
     */
    async resendPasswordResetOtp(
        dto: SellerForgotPasswordResendOtpDto,
        ipAddress?: string,
        deviceInfo?: Record<string, any>,
    ) {
        const { identifier } = dto;
        const isMobile = /^7\d{8}$/.test(identifier);
        const OTP_RESEND_COOLDOWN = parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10);
        const OTP_EXPIRES_IN_SECONDS = parseInt(process.env.OTP_EXPIRES_IN_SECONDS || '300', 10);

        // Find seller by email or mobile
        const where = isMobile ? { mobile: identifier } : { email: identifier };
        const seller = await this.prisma.sellerAccount.findFirst({ where });

        if (!seller) {
            throw new NotFoundException('Incorrect email or phone');
        }

        // Check if account is active
        if (seller.status !== 'ACTIVE') {
            throw new UnauthorizedException('Your account is not active. Please contact support.');
        }

        // Check cooldown
        const recentOtp = await this.prisma.sellerOtp.findFirst({
            where: {
                identifier,
                purpose: 'PASSWORD_RESET',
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

        if (isMobile) {
            // Resend mobile OTP
            const result = await this.sellerOtpService.createMobileOtp(identifier, 'PASSWORD_RESET', seller.id);

            // Handle case where OTP was already sent recently
            if (result.alreadySent) {
                return {
                    message: 'OTP has already been sent recently',
                    identifier,
                    expiresAt: result.expiresAt,
                    resendCooldown: result.remainingSeconds,
                };
            }

            this.logger.log(`Password reset OTP resent to mobile ${identifier} for seller ${seller.partnerId}`);

            return {
                message: 'OTP resent to your mobile number',
                identifier,
                expiresAt: result.expiresAt,
                resendCooldown: OTP_RESEND_COOLDOWN,
            };
        }

        // Resend email OTP
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        const expiresAt = new Date(Date.now() + OTP_EXPIRES_IN_SECONDS * 1000);

        // Save OTP to SellerOtp table
        await this.prisma.sellerOtp.create({
            data: {
                identifier,
                code,
                expiresAt,
                purpose: 'PASSWORD_RESET',
                sellerId: seller.id,
            },
        });

        // Send email
        const sent = await this.sellerEmailSenderService.sendOtpEmail(identifier, code);

        this.logger.log(`Password reset OTP resent to email ${identifier} for seller ${seller.partnerId}`);

        return {
            message: sent ? 'OTP resent to your email address' : 'OTP generated (delivery may have failed)',
            identifier,
            expiresAt,
            resendCooldown: OTP_RESEND_COOLDOWN,
        };
    }

    /**
     * Generate JWT token for authenticated seller
     */
    private generateToken(id: string, partnerId: string, mobile: string): string {
        const payload = { sub: id, partnerId, mobile, type: 'seller' };
        return this.jwtService.sign(payload);
    }

    // ========================================
    // Temporary Signup Session Management
    // In production, use Redis or similar cache
    // For now, we store in a simple in-memory map or database table
    // ========================================

    private signupSessions: Map<string, {
        passwordHash: string;
        salt: string;
        termsAccepted: boolean;
        email?: string;
        createdAt: Date;
    }> = new Map();

    private async storeSignupSession(
        mobile: string,
        passwordHash: string,
        salt: string,
        termsAccepted: boolean,
    ): Promise<void> {
        this.signupSessions.set(mobile, {
            passwordHash,
            salt,
            termsAccepted,
            createdAt: new Date(),
        });

        // Auto-cleanup after 30 minutes
        setTimeout(() => {
            this.signupSessions.delete(mobile);
        }, 30 * 60 * 1000);
    }

    private async getSignupSession(mobile: string) {
        const session = this.signupSessions.get(mobile);
        if (!session) return null;

        // Check if session is expired (30 minutes)
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
        if (session.createdAt < thirtyMinutesAgo) {
            this.signupSessions.delete(mobile);
            return null;
        }

        return session;
    }

    private async updateSignupSessionEmail(mobile: string, email: string): Promise<void> {
        const session = this.signupSessions.get(mobile);
        if (session) {
            session.email = email;
            this.signupSessions.set(mobile, session);
        }
    }

    private async deleteSignupSession(mobile: string): Promise<void> {
        this.signupSessions.delete(mobile);
    }
}
