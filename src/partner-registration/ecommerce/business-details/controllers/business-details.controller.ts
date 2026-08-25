import {
    Controller,
    Post,
    Get,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
    UseInterceptors,
    UploadedFiles,
    BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { BusinessDetailsService } from '../services/business-details.service';
import { SellerWhatsappVerificationService } from '../services/seller-whatsapp-verification.service';
import {
    SendWhatsappOtpDto,
    VerifyWhatsappOtpDto,
    ResendWhatsappOtpDto,
} from '../dto/whatsapp-verification.dto';
import { SubmitBusinessDetailsDto } from '../dto/submit-business-details.dto';

/**
 * Business Details Controller
 * Handles seller business registration (Step 2 of seller registration)
 *
 * All endpoints require seller JWT authentication
 */
@Controller('partners/ecommerce/registration/business-details')
@UseGuards(AuthGuard('seller-jwt'))
export class BusinessDetailsController {
    constructor(
        private businessDetailsService: BusinessDetailsService,
        private whatsappVerificationService: SellerWhatsappVerificationService,
    ) { }

    /**
     * Initialize business details for authenticated seller
     * Optional endpoint - business details are auto-created during signup
     * Useful for testing or manual initialization
     *
     * POST /partners/ecommerce/registration/business-details/initialize
     */
    @Post('initialize')
    @HttpCode(HttpStatus.CREATED)
    async initializeBusinessDetails(@Request() req) {
        const { id: sellerId, partnerId, storeId } = req.user;
        const businessDetails = await this.businessDetailsService.createBusinessDetailsDisabled(
            sellerId,
            partnerId,
            storeId
        );

        return {
            success: true,
            message: 'Business details initialized successfully',
            data: businessDetails,
        };
    }

    /**
     * Get business details for authenticated seller
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async getBusinessDetails(@Request() req) {
        const { id: sellerId } = req.user;
        const businessDetails = await this.businessDetailsService.getBusinessDetails(sellerId);

        if (!businessDetails) {
            return {
                success: true,
                message: 'Business details not initialized',
                data: null,
            };
        }

        return {
            success: true,
            message: 'Business details retrieved successfully',
            data: businessDetails,
        };
    }

    /**
     * Submit business details with file uploads
     */
    @Post('submit')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(
        FileFieldsInterceptor([
            { name: 'sellerNicFront', maxCount: 1 },
            { name: 'sellerNicBack', maxCount: 1 },
            { name: 'sellerPassport', maxCount: 1 },
            { name: 'businessRegistrationCert', maxCount: 1 },
            { name: 'picNicFront', maxCount: 1 },
            { name: 'picNicBack', maxCount: 1 },
            { name: 'picPassport', maxCount: 1 },
        ])
    )
    async submitBusinessDetails(
        @Request() req,
        @Body() dto: SubmitBusinessDetailsDto,
        @UploadedFiles() files: {
            sellerNicFront?: Express.Multer.File[];
            sellerNicBack?: Express.Multer.File[];
            sellerPassport?: Express.Multer.File[];
            businessRegistrationCert?: Express.Multer.File[];
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        }
    ) {
        const { id: sellerId } = req.user;
        const businessDetails = await this.businessDetailsService.submitBusinessDetails(
            sellerId,
            dto,
            files
        );

        return {
            success: true,
            message: 'Business details submitted successfully. Awaiting admin approval.',
            data: businessDetails,
        };
    }

    // ==================== WHATSAPP VERIFICATION ENDPOINTS ====================

    /**
     * Send OTP to WhatsApp number for verification
     */
    @Post('whatsapp/send-otp')
    @HttpCode(HttpStatus.OK)
    async sendWhatsappOtp(@Request() req, @Body() dto: SendWhatsappOtpDto) {
        const { id: sellerId } = req.user;
        const result = await this.whatsappVerificationService.sendWhatsappOtp(
            dto.whatsappNumber,
            sellerId
        );

        if (result.alreadySent) {
            return {
                success: true,
                message: `OTP was already sent recently. Please wait ${result.remainingSeconds} seconds before requesting a new code.`,
                whatsappNumber: dto.whatsappNumber,
                expiresAt: result.expiresAt,
                resendCooldown: result.remainingSeconds,
            };
        }

        return {
            success: true,
            message: 'OTP sent successfully to your WhatsApp number',
            whatsappNumber: dto.whatsappNumber,
            expiresAt: result.expiresAt,
            resendCooldown: 60,
        };
    }

    /**
     * Verify WhatsApp OTP
     */
    @Post('whatsapp/verify-otp')
    @HttpCode(HttpStatus.OK)
    async verifyWhatsappOtp(@Request() req, @Body() dto: VerifyWhatsappOtpDto) {
        const { id: sellerId } = req.user;
        await this.whatsappVerificationService.verifyWhatsappOtp(
            dto.whatsappNumber,
            dto.code,
            sellerId
        );

        return {
            success: true,
            message: 'WhatsApp number verified successfully',
            whatsappNumber: dto.whatsappNumber,
        };
    }

    /**
     * Resend WhatsApp OTP
     */
    @Post('whatsapp/resend-otp')
    @HttpCode(HttpStatus.OK)
    async resendWhatsappOtp(@Request() req, @Body() dto: ResendWhatsappOtpDto) {
        const { id: sellerId } = req.user;
        const result = await this.whatsappVerificationService.resendWhatsappOtp(
            dto.whatsappNumber,
            sellerId
        );

        if (result.alreadySent) {
            throw new BadRequestException(
                `Please wait ${result.remainingSeconds} seconds before requesting a new code`
            );
        }

        return {
            success: true,
            message: 'OTP resent to your WhatsApp number',
            whatsappNumber: dto.whatsappNumber,
            expiresAt: result.expiresAt,
            resendCooldown: 60,
        };
    }
}
