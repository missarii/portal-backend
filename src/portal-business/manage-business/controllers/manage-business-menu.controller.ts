import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { DeleteMenuImagesDto } from '../dto/delete-menu-images.dto';
import {
  ManageBusinessMenuDeleteResponseDto,
  ManageBusinessMenuResponseDto,
  ManageBusinessMenuUploadResponseDto,
} from '../dto/manage-business-menu-response.dto';
import { ManageBusinessMenuService } from '../services/manage-business-menu.service';

@ApiTags('Portal Business — Manage Business Menu')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/menu')
export class ManageBusinessMenuController {
  constructor(private readonly menuService: ManageBusinessMenuService) {}

  @Get()
  @ApiOperation({ summary: 'List menu images for a registration-completed listing' })
  @ApiOkResponse({ type: ManageBusinessMenuResponseDto })
  list(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessMenuResponseDto> {
    return this.menuService.list(req.user.id, businessId);
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload a menu image (max 20, 5MB, JPEG/PNG/WEBP)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessMenuUploadResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ManageBusinessMenuUploadResponseDto> {
    return this.menuService.upload(req.user.id, businessId, file);
  }

  @Post('delete')
  @ApiOperation({ summary: 'Bulk delete menu images belonging to this business' })
  @ApiOkResponse({ type: ManageBusinessMenuDeleteResponseDto })
  delete(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: DeleteMenuImagesDto,
  ): Promise<ManageBusinessMenuDeleteResponseDto> {
    return this.menuService.delete(req.user.id, businessId, dto);
  }
}
