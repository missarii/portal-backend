import {
    Controller,
    Get,
    Post,
    Body,
    UseGuards,
    Req,
    UseInterceptors,
    UploadedFile,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { BankDetailsService } from '../services/bank-details.service';
import { UpdateBankDetailsDto } from '../dto/update-bank-details.dto';
import { BankDetailsResponseDto } from '../dto/bank-details-response.dto';

@Controller('partners/ecommerce/account/bank-details')
@UseGuards(AuthGuard('seller-jwt'))
export class BankDetailsController {
    constructor(private readonly bankDetailsService: BankDetailsService) { }

    @Get()
    async getBankDetails(@Req() req: any): Promise<{
        success: boolean;
        data: BankDetailsResponseDto;
    }> {
        const { id: sellerId } = req.user;
        const data = await this.bankDetailsService.getBankDetails(
            sellerId,
        );
        return { success: true, data };
    }

    @Post('update')
    @UseInterceptors(FileInterceptor('bankStatement'))
    async updateBankDetails(
        @Req() req: any,
        @Body() dto: UpdateBankDetailsDto,
        @UploadedFile() file?: Express.Multer.File,
    ): Promise<{
        success: boolean;
        message: string;
        data: BankDetailsResponseDto;
    }> {
        const { id: sellerId } = req.user;
        return await this.bankDetailsService.updateBankDetails(
            sellerId,
            dto,
            file,
        );
    }
}
