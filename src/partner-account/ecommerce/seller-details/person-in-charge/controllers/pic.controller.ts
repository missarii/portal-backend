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
import { PicService } from '../services/pic.service';
import { UpdatePicDto } from '../dto/update-pic.dto';
import { PicResponseDto } from '../dto/pic-response.dto';

@Controller('partners/ecommerce/account/person-in-charge')
@UseGuards(AuthGuard('seller-jwt'))
export class PicController {
    constructor(private readonly picService: PicService) { }

    @Get()
    async getPic(@Req() req: any): Promise<{ success: boolean; data: PicResponseDto }> {
        const { id: sellerId } = req.user;
        const data = await this.picService.getPic(sellerId);
        return { success: true, data };
    }

    @Post('update')
    @UseInterceptors(
        FileFieldsInterceptor([
            { name: 'picNicFront', maxCount: 1 },
            { name: 'picNicBack', maxCount: 1 },
            { name: 'picPassport', maxCount: 1 },
        ]),
    )
    async updatePic(
        @Req() req: any,
        @Body() dto: UpdatePicDto,
        @UploadedFiles()
        files?: {
            picNicFront?: Express.Multer.File[];
            picNicBack?: Express.Multer.File[];
            picPassport?: Express.Multer.File[];
        },
    ): Promise<{ success: boolean; message: string; data: PicResponseDto }> {
        const { id: sellerId } = req.user;
        return await this.picService.updatePic(sellerId, dto, files);
    }
}
