import {
    Controller,
    Get,
    Patch,
    Post,
    Body,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SellerJwtAuthGuard } from '../../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerAccountStoreService } from '../services/seller-account-store.service';
import {
    StoreAccountResponseDto,
    UpdateStoreNameDto,
    UpdateStoreCategoriesDto,
    ActivateHolidayModeDto,
} from '../dto';

/**
 * Seller Account Store Controller
 * Handles store management in seller account section
 *
 * Base path: /partners/ecommerce/account/store
 * All endpoints require seller JWT authentication
 */
@Controller('partners/ecommerce/account/store')
@UseGuards(SellerJwtAuthGuard)
export class SellerAccountStoreController {
    private readonly logger = new Logger(SellerAccountStoreController.name);

    constructor(private readonly storeAccountService: SellerAccountStoreService) { }

    /**
     * Get all store details
     *
     * GET /partners/ecommerce/account/store
     *
     * @returns Complete store details including categories, logo, banner, and holiday mode
     */
    @Get()
    async getStoreDetails(@Request() req): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Get store details request for seller: ${sellerId}`);

        const store = await this.storeAccountService.getStoreDetails(sellerId);

        return {
            success: true,
            message: 'Store details retrieved successfully',
            data: store,
        };
    }

    /**
     * Update store name
     * Note: Store name changes are restricted to once every 180 days
     *
     * PATCH /partners/ecommerce/account/store/name
     *
     * @param dto - New store name
     * @returns Updated store details
     */
    @Patch('name')
    @HttpCode(HttpStatus.OK)
    async updateStoreName(
        @Request() req,
        @Body() dto: UpdateStoreNameDto
    ): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Update store name request for seller: ${sellerId}`);

        return await this.storeAccountService.updateStoreName(sellerId, dto);
    }

    /**
     * Update store categories
     *
     * PATCH /partners/ecommerce/account/store/categories
     *
     * @param dto - New category IDs
     * @returns Updated store details
     */
    @Patch('categories')
    @HttpCode(HttpStatus.OK)
    async updateCategories(
        @Request() req,
        @Body() dto: UpdateStoreCategoriesDto
    ): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Update categories request for seller: ${sellerId}`);

        const store = await this.storeAccountService.updateCategories(sellerId, dto);

        return {
            success: true,
            message: 'Your changes have been updated successfully',
            data: store,
        };
    }

    /**
     * Upload store logo
     *
     * POST /partners/ecommerce/account/store/logo
     *
     * @param file - Logo image file (JPEG, PNG, WEBP - max 10MB)
     * @returns Updated store details with logo URL
     */
    @Post('logo')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(FileInterceptor('logo'))
    async uploadLogo(
        @Request() req,
        @UploadedFile() file: Express.Multer.File
    ): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Upload logo request for seller: ${sellerId}`);

        if (!file) {
            throw new BadRequestException('Logo file is required');
        }

        const store = await this.storeAccountService.uploadLogo(sellerId, file);

        return {
            success: true,
            message: 'Logo uploaded successfully',
            data: store,
        };
    }

    /**
     * Upload store banner
     *
     * POST /partners/ecommerce/account/store/banner
     *
     * @param file - Banner image file (JPEG, PNG, WEBP - max 10MB)
     * @returns Updated store details with banner URL
     */
    @Post('banner')
    @HttpCode(HttpStatus.OK)
    @UseInterceptors(FileInterceptor('banner'))
    async uploadBanner(
        @Request() req,
        @UploadedFile() file: Express.Multer.File
    ): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Upload banner request for seller: ${sellerId}`);

        if (!file) {
            throw new BadRequestException('Banner file is required');
        }

        const store = await this.storeAccountService.uploadBanner(sellerId, file);

        return {
            success: true,
            message: 'Banner uploaded successfully',
            data: store,
        };
    }

    /**
     * Activate holiday mode
     *
     * POST /partners/ecommerce/account/store/holiday-mode/activate
     *
     * @param dto - Holiday mode start and end dates
     * @returns Updated store details with holiday mode activated
     */
    @Post('holiday-mode/activate')
    @HttpCode(HttpStatus.OK)
    async activateHolidayMode(
        @Request() req,
        @Body() dto: ActivateHolidayModeDto
    ): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Activate holiday mode request for seller: ${sellerId}`);

        const store = await this.storeAccountService.activateHolidayMode(sellerId, dto);

        // Format dates for display (DD.MM.YYYY)
        const startDate = new Date(dto.startDate);
        const formattedStart = startDate.toLocaleDateString('en-GB').replace(/\//g, '.');

        // Generate dynamic message based on whether end date is provided
        let message: string;
        if (dto.endDate) {
            const endDate = new Date(dto.endDate);
            const formattedEnd = endDate.toLocaleDateString('en-GB').replace(/\//g, '.');
            message = `Holiday Mode is now active from ${formattedStart} to ${formattedEnd} & Your store is paused for new orders`;
        } else {
            message = `Holiday Mode is now active from ${formattedStart} until you deactivate it & Your store is paused for new orders`;
        }

        return {
            success: true,
            message,
            data: store,
        };
    }

    /**
     * Deactivate holiday mode
     *
     * POST /partners/ecommerce/account/store/holiday-mode/deactivate
     *
     * @returns Updated store details with holiday mode deactivated
     */
    @Post('holiday-mode/deactivate')
    @HttpCode(HttpStatus.OK)
    async deactivateHolidayMode(@Request() req): Promise<{ success: boolean; message: string; data: StoreAccountResponseDto }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Deactivate holiday mode request for seller: ${sellerId}`);

        const store = await this.storeAccountService.deactivateHolidayMode(sellerId);

        return {
            success: true,
            message: 'Holiday Mode is now deactivated & Your store is live and accepting orders',
            data: store,
        };
    }
}
