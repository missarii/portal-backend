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
import { IsString, Matches } from 'class-validator';
import { BusinessTypeService } from '../services/business-type.service';
import { ChangeBusinessTypeDto } from '../dto/change-business-type.dto';
import { BusinessTypeResponseDto } from '../dto/business-type-response.dto';
import { OtpSendResponseDto } from '../../common/dto/otp-send-response.dto';

class VerifyOtpDto {
    @IsString()
    code: string;
}

class VerifyWhatsappOtpDto {
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    whatsappNumber: string;

    @IsString()
    code: string;
}

class RequestWhatsappDto {
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    whatsappNumber: string;
}

@Controller('partners/ecommerce/account/business-type')
@UseGuards(AuthGuard('seller-jwt'))
export class BusinessTypeController {
    constructor(private readonly businessTypeService: BusinessTypeService) { }

    @Get()
    async getBusinessType(@Req() req: any): Promise<{
        success: boolean;
        data: BusinessTypeResponseDto;
    }> {
        const { id: sellerId } = req.user;
        const data = await this.businessTypeService.getBusinessType(sellerId);
        return { success: true, data };
    }

    // ==================== STEP 1: IDENTITY VERIFICATION ====================

    /**
     * Step 1a: Send OTP to registered mobile to verify identity
     * Must be called first before changing business type
     */
    @Post('change/verify/send-mobile-otp')
    async sendMobileOtp(@Req() req: any): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.sendMobileOtp(sellerId);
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
     * Step 1b: Verify the mobile OTP
     * On success, grants a 10-minute authorization window to proceed with WhatsApp verification
     */
    @Post('change/verify/verify-mobile-otp')
    async verifyMobileOtp(
        @Req() req: any,
        @Body() dto: VerifyOtpDto,
    ): Promise<{ message: string; expiresAt: Date }> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.verifyMobileOtp(sellerId, dto.code);
        return { message: 'Mobile verified successfully', expiresAt: result.expiresAt };
    }

    /**
     * Step 1a (alt): Send OTP to registered email to verify identity
     */
    @Post('change/verify/send-email-otp')
    async sendEmailOtp(@Req() req: any): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.sendEmailOtp(sellerId);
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
     * Step 1b (alt): Verify the email OTP
     * On success, grants a 10-minute authorization window to proceed with WhatsApp verification
     */
    @Post('change/verify/verify-email-otp')
    async verifyEmailOtp(
        @Req() req: any,
        @Body() dto: VerifyOtpDto,
    ): Promise<{ message: string; expiresAt: Date }> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.verifyEmailOtp(sellerId, dto.code);
        return { message: 'Email verified successfully', expiresAt: result.expiresAt };
    }

    // ==================== STEP 2: WHATSAPP VERIFICATION ====================

    /**
     * Step 2a: Send OTP to the new business WhatsApp number
     * Must be called within the 10-minute authorization window from step 1
     */
    @Post('change/verify/request-whatsapp-otp')
    async requestWhatsappOtp(
        @Req() req: any,
        @Body() dto: RequestWhatsappDto,
    ): Promise<OtpSendResponseDto> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.requestWhatsappOtp(
            sellerId,
            dto.whatsappNumber,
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
     * Step 2b: Verify the WhatsApp OTP
     * Must include the whatsappNumber that was sent the OTP in step 2a
     * On success, OTP is marked verified in DB — checked at final submission
     */
    @Post('change/verify/verify-whatsapp-otp')
    async verifyWhatsappOtp(
        @Req() req: any,
        @Body() dto: VerifyWhatsappOtpDto,
    ): Promise<{ message: string; whatsappNumber: string }> {
        const { id: sellerId } = req.user;
        const result = await this.businessTypeService.verifyWhatsappOtp(sellerId, dto.whatsappNumber, dto.code);
        return { message: 'WhatsApp number verified successfully', whatsappNumber: result.whatsappNumber };
    }

    // ==================== STEP 3: SUBMIT CHANGE ====================

    /**
     * Step 3: Submit business type change with company details and document uploads
     * Requires:
     *   - Identity OTP verified (step 1)
     *   - WhatsApp OTP verified (step 2)
     *   - Company fields in body
     *   - Document files in multipart form
     */
    @Post('change')
    @UseInterceptors(
        FileFieldsInterceptor([
            { name: 'businessRegistrationCert', maxCount: 1 },
            { name: 'picNicFront', maxCount: 1 },
            { name: 'picNicBack', maxCount: 1 },
            { name: 'picPassport', maxCount: 1 },
        ]),
    )
    async changeBusinessType(
        @Req() req: any,
        @Body() dto: ChangeBusinessTypeDto,
        @UploadedFiles()
        files?: {
            businessRegistrationCert?: Express.Multer.File[];
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        },
    ): Promise<{
        success: boolean;
        message: string;
        data: BusinessTypeResponseDto;
    }> {
        const { id: sellerId } = req.user;
        return this.businessTypeService.changeBusinessType(sellerId, dto, files);
    }
}
