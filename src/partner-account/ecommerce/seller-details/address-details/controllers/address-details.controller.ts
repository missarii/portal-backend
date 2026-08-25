import { Controller, Get, Post, Body, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AddressDetailsService } from '../services/address-details.service';
import { UpdateAddressDetailsDto } from '../dto/update-address-details.dto';
import { AddressDetailsResponseDto } from '../dto/address-details-response.dto';

@Controller('partners/ecommerce/account/address-details')
@UseGuards(AuthGuard('seller-jwt'))
export class AddressDetailsController {
    constructor(
        private readonly addressDetailsService: AddressDetailsService,
    ) { }

    @Get()
    async getAddressDetails(@Req() req: any): Promise<{
        success: boolean;
        data: AddressDetailsResponseDto;
    }> {
        const { id: sellerId } = req.user;
        const data = await this.addressDetailsService.getAddressDetails(
            sellerId,
        );
        return { success: true, data };
    }

    @Post('update')
    async updateAddressDetails(
        @Req() req: any,
        @Body() dto: UpdateAddressDetailsDto,
    ): Promise<{
        success: boolean;
        message: string;
        data: AddressDetailsResponseDto;
    }> {
        const { id: sellerId } = req.user;
        return await this.addressDetailsService.updateAddressDetails(
            sellerId,
            dto,
        );
    }
}
