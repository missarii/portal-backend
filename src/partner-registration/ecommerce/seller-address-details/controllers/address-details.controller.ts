import { Controller, Get, Post, Body, UseGuards, Request, HttpCode, HttpStatus, Logger } from '@nestjs/common';
import { AddressDetailsService } from '../services/address-details.service';
import { SubmitAddressDetailsDto, AddressDetailsResponseDto } from '../dto';
import { SellerJwtAuthGuard } from '../../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';

@Controller('partners/ecommerce/registration/address-details')
@UseGuards(SellerJwtAuthGuard)
export class AddressDetailsController {
    private readonly logger = new Logger(AddressDetailsController.name);

    constructor(private readonly addressDetailsService: AddressDetailsService) { }

    /**
     * Initialize address details (DISABLED -> ACTIVE)
     * Optional endpoint for testing/manual initialization
     */
    @Post('initialize')
    @HttpCode(HttpStatus.OK)
    async initializeAddressDetails(@Request() req): Promise<{ message: string }> {
        const { id: sellerId } = req.user;
        this.logger.log(`Initialize address details request for seller: ${sellerId}`);

        await this.addressDetailsService.initializeAddressDetails(sellerId);

        return {
            message: 'Address details initialized successfully',
        };
    }

    /**
     * Get address details
     */
    @Get()
    async getAddressDetails(@Request() req): Promise<AddressDetailsResponseDto> {
        const { id: sellerId } = req.user;
        this.logger.log(`Get address details request for seller: ${sellerId}`);
        return this.addressDetailsService.getAddressDetails(sellerId);
    }

    /**
     * Submit address details
     * Automatically approves and marks registration as complete
     */
    @Post('submit')
    @HttpCode(HttpStatus.OK)
    async submitAddressDetails(
        @Request() req,
        @Body() dto: SubmitAddressDetailsDto
    ): Promise<AddressDetailsResponseDto> {
        const { id: sellerId } = req.user;
        this.logger.log(`Submit address details request for seller: ${sellerId}`);
        return this.addressDetailsService.submitAddressDetails(sellerId, dto);
    }
}
