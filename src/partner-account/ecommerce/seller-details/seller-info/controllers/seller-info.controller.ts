import {
    Controller,
    Get,
    Post,
    Body,
    UseGuards,
    Req,
    UseInterceptors,
    UploadedFiles,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { SellerInfoService } from '../services/seller-info.service';
import { SellerWhatsappChangeService } from '../services/seller-whatsapp-change.service';
import { UpdateSellerInfoDto } from '../dto/update-seller-info.dto';
import { SellerInfoResponseDto } from '../dto/seller-info-response.dto';
import { VerifyCodeDto } from '../dto/verify-code.dto';
import { RequestNewWhatsappDto } from '../dto/request-new-whatsapp.dto';
import { OtpSendResponseDto } from '../../common/dto/otp-send-response.dto';

/**
 * Controller for managing seller info updates (LOCAL_SELLER only)
 * All changes require admin approval
 */
@Controller('partners/ecommerce/account/seller-info')
@UseGuards(AuthGuard('seller-jwt'))
export class SellerInfoController {
    constructor(
        private readonly sellerInfoService: SellerInfoService,
        private readonly whatsappChangeService: SellerWhatsappChangeService,
    ) { }

    /**
     * GET /partners/ecommerce/account/seller-info
     * Get current seller info with pending status
     */
    @Get()
    async getSellerInfo(@Req() req: any): Promise<{
        success: boolean;
        data: SellerInfoResponseDto;
    }> {
        const { id: sellerId } = req.user;
        const data = await this.sellerInfoService.getSellerInfo(sellerId);
        return {
            success: true,
            data,
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/update
     * Submit seller info update for admin review
     * Supports file uploads for ID documents
     */
    @Post('update')
    @UseInterceptors(
        FileFieldsInterceptor([
            { name: 'sellerNicFront', maxCount: 1 },
            { name: 'sellerNicBack', maxCount: 1 },
            { name: 'sellerPassport', maxCount: 1 },
        ]),
    )
    async updateSellerInfo(
        @Req() req: any,
        @Body() dto: UpdateSellerInfoDto,
        @UploadedFiles()
        files?: {
            sellerNicFront?: Express.Multer.File[];
            sellerNicBack?: Express.Multer.File[];
            sellerPassport?: Express.Multer.File[];
        },
    ): Promise<{
        success: boolean;
        message: string;
        data: SellerInfoResponseDto;
    }> {
        const { id: sellerId } = req.user;
        return await this.sellerInfoService.updateSellerInfo(
            sellerId,
            dto,
            files,
        );
    }

    // ==================== WHATSAPP CHANGE ENDPOINTS ====================

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/mobile/send-otp
     * Step 1: Send mobile OTP for WhatsApp change authorization
     */
    @Post('whatsapp/change/mobile/send-otp')
    async sendMobileOtp(@Req() req: any): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.sendMobileVerificationOtp(
            sellerId,
        );

        return {
            message: result.alreadySent
                ? 'OTP has already been sent recently'
                : 'OTP sent successfully',
            expiresAt: result.expiresAt,
            resendCooldown: result.alreadySent
                ? result.remainingSeconds!
                : parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/mobile/verify-otp
     * Step 2: Verify mobile OTP and grant authorization window
     */
    @Post('whatsapp/change/mobile/verify-otp')
    async verifyMobileOtp(
        @Req() req: any,
        @Body() dto: VerifyCodeDto,
    ): Promise<{ message: string; expiresAt: Date }> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.verifyMobileOtp(
            sellerId,
            dto.code,
        );

        return {
            message: 'Mobile verified successfully',
            expiresAt: result.expiresAt,
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/email/send-otp
     * Step 3: Send email OTP for WhatsApp change authorization
     */
    @Post('whatsapp/change/email/send-otp')
    async sendEmailOtp(@Req() req: any): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.sendEmailVerificationOtp(
            sellerId,
        );

        return {
            message: result.alreadySent
                ? 'OTP has already been sent recently'
                : 'OTP sent successfully',
            expiresAt: result.expiresAt,
            resendCooldown: result.alreadySent
                ? result.remainingSeconds!
                : parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/email/verify-otp
     * Step 4: Verify email OTP and grant authorization window
     */
    @Post('whatsapp/change/email/verify-otp')
    async verifyEmailOtp(
        @Req() req: any,
        @Body() dto: VerifyCodeDto,
    ): Promise<{ message: string; expiresAt: Date }> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.verifyEmailOtp(
            sellerId,
            dto.code,
        );

        return {
            message: 'Email verified successfully',
            expiresAt: result.expiresAt,
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/new/send-otp
     * Step 5: Request new WhatsApp number and send OTP
     */
    @Post('whatsapp/change/new/send-otp')
    async requestNewWhatsapp(
        @Req() req: any,
        @Body() dto: RequestNewWhatsappDto,
    ): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.requestNewWhatsapp(
            sellerId,
            dto.newWhatsapp,
        );

        return {
            message: result.alreadySent
                ? 'OTP has already been sent recently'
                : 'OTP sent successfully',
            expiresAt: result.expiresAt,
            resendCooldown: result.alreadySent
                ? result.remainingSeconds!
                : parseInt(process.env.OTP_RESEND_COOLDOWN || '60', 10),
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/new/verify-otp
     * Step 6: Verify new WhatsApp OTP and complete the change
     */
    @Post('whatsapp/change/new/verify-otp')
    async verifyNewWhatsappOtp(
        @Req() req: any,
        @Body() dto: VerifyCodeDto,
    ): Promise<{ message: string; newWhatsapp: string }> {
        const { id: sellerId } = req.user;
        const result = await this.whatsappChangeService.verifyNewWhatsappOtp(
            sellerId,
            dto.code,
        );

        return {
            message: 'WhatsApp number updated successfully',
            newWhatsapp: result.newWhatsapp,
        };
    }

    /**
     * POST /partners/ecommerce/account/seller-info/whatsapp/change/cancel
     * Cancel pending WhatsApp change
     */
    @Post('whatsapp/change/cancel')
    async cancelWhatsappChange(@Req() req: any): Promise<{ message: string }> {
        const { id: sellerId } = req.user;
        await this.whatsappChangeService.cancelWhatsappChange(sellerId);

        return { message: 'WhatsApp change request cancelled' };
    }
}
