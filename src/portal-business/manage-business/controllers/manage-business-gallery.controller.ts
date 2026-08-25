import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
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
import { DeleteGalleryImagesDto } from '../dto/delete-gallery-images.dto';
import { ListGalleryQueryDto } from '../dto/list-gallery-query.dto';
import {
  ManageBusinessGalleryDeleteResponseDto,
  ManageBusinessGalleryListResponseDto,
  ManageBusinessGalleryUploadResponseDto,
} from '../dto/manage-business-gallery-response.dto';
import { ManageBusinessGalleryService } from '../services/manage-business-gallery.service';

@ApiTags('Portal Business — Manage Business Gallery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/gallery')
export class ManageBusinessGalleryController {
  constructor(private readonly galleryService: ManageBusinessGalleryService) {}

  @Get()
  @ApiOperation({
    summary:
      'List gallery images (paginated) with All / Your Uploads / User Uploads counts',
  })
  @ApiOkResponse({ type: ManageBusinessGalleryListResponseDto })
  list(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Query() query: ListGalleryQueryDto,
  ): Promise<ManageBusinessGalleryListResponseDto> {
    return this.galleryService.list(req.user.id, businessId, query);
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload a gallery image (owner, max 12, 5MB, JPEG/PNG/WEBP)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessGalleryUploadResponseDto })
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
  ): Promise<ManageBusinessGalleryUploadResponseDto> {
    return this.galleryService.upload(req.user.id, businessId, file);
  }

  @Post('delete')
  @ApiOperation({
    summary: 'Bulk delete gallery images belonging to this business',
  })
  @ApiOkResponse({ type: ManageBusinessGalleryDeleteResponseDto })
  delete(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: DeleteGalleryImagesDto,
  ): Promise<ManageBusinessGalleryDeleteResponseDto> {
    return this.galleryService.delete(req.user.id, businessId, dto);
  }
}
