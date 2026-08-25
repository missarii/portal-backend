import { Controller, Get, UseGuards, Req } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { BusinessDetailsService } from '../services/business-details.service';
import { BusinessDetailsResponseDto } from '../dto/business-details-response.dto';

@Controller('partners/ecommerce/account/business-details')
@UseGuards(AuthGuard('seller-jwt'))
export class BusinessDetailsController {
    constructor(
        private readonly businessDetailsService: BusinessDetailsService,
    ) { }

    @Get()
    async getBusinessDetails(@Req() req: any): Promise<{
        success: boolean;
        data: BusinessDetailsResponseDto;
    }> {
        const { id: sellerId } = req.user;
        const data =
            await this.businessDetailsService.getBusinessDetails(
                sellerId,
            );
        return { success: true, data };
    }
}
