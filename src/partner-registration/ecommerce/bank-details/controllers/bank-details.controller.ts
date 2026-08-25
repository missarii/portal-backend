import {
    Controller,
    Get,
    Post,
    Body,
    UseGuards,
    Request,
    UseInterceptors,
    UploadedFile,
    Logger,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { BankDetailsService } from '../services';
import { SubmitBankDetailsDto, BankDetailsResponseDto } from '../dto';

/**
 * Controller for Bank Details (Step 3 of seller registration)
 */
@Controller('partners/ecommerce/registration/bank-details')
@UseGuards(SellerJwtAuthGuard)
export class BankDetailsController {
    private readonly logger = new Logger(BankDetailsController.name);

    constructor(private readonly bankDetailsService: BankDetailsService) { }

    /**
     * Initialize bank details for authenticated seller
     * Optional endpoint - bank details are auto-created during signup
     * Useful for testing or manual initialization
     * 
     * POST /partners/ecommerce/registration/bank-details/initialize
     */
    @Post('initialize')
    @HttpCode(HttpStatus.CREATED)
    async initializeBankDetails(@Request() req: any) {
        const { id: sellerId, partnerId } = req.user;

        // Check if already exists
        let bankDetails;
        try {
            bankDetails = await this.bankDetailsService.getBankDetails(sellerId);
            this.logger.log(`Bank details already exists for seller: ${sellerId}`);
        } catch (error) {
            // Not found, create new
            // Note: We need storeId - get it from seller's store
            await this.bankDetailsService.createBankDetailsDisabled(sellerId, partnerId, null);
            bankDetails = await this.bankDetailsService.getBankDetails(sellerId);
            this.logger.log(`Bank details initialized for seller: ${sellerId}`);
        }

        return {
            success: true,
            message: 'Bank details initialized successfully',
            data: bankDetails,
        };
    }

    /**
     * Get bank details for the authenticated seller
     * GET /partners/ecommerce/registration/bank-details
     */
    @Get()
    async getBankDetails(@Request() req: any): Promise<BankDetailsResponseDto> {
        this.logger.log(`Getting bank details for seller: ${req.user.id}`);
        return this.bankDetailsService.getBankDetails(req.user.id);
    }

    /**
     * Submit bank details
     * POST /partners/ecommerce/registration/bank-details/submit
     */
    @Post('submit')
    @UseInterceptors(FileInterceptor('bankStatement'))
    async submitBankDetails(
        @Request() req: any,
        @Body() dto: SubmitBankDetailsDto,
        @UploadedFile() bankStatement: Express.Multer.File
    ): Promise<BankDetailsResponseDto> {
        this.logger.log(`Submitting bank details for seller: ${req.user.id}`);
        return this.bankDetailsService.submitBankDetails(req.user.id, dto, bankStatement);
    }
}
