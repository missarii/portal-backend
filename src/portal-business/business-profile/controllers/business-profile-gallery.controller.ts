import {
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
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import {
  ListProfileGalleryQueryDto,
  ProfileGalleryListResponseDto,
  ProfileGalleryUploadResponseDto,
} from '../dto/profile-gallery-response.dto';
import { BusinessProfileGalleryService } from '../services/business-profile-gallery.service';

@ApiTags('Portal Business — Profile')
@Controller('portal-business/profile/:businessId/gallery')
export class BusinessProfileGalleryController {
  constructor(
    private readonly galleryService: BusinessProfileGalleryService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'List public gallery media (All / By Owner / By Users)',
  })
  @ApiOkResponse({ type: ProfileGalleryListResponseDto })
  list(
    @Param('businessId') businessId: string,
    @Query() query: ListProfileGalleryQueryDto,
  ): Promise<ProfileGalleryListResponseDto> {
    return this.galleryService.list(businessId, query);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Upload a user gallery photo (max 4 per user, 5MB, JPEG/PNG/WEBP)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ProfileGalleryUploadResponseDto })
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
  ): Promise<ProfileGalleryUploadResponseDto> {
    return this.galleryService.upload(req.user.id, businessId, file);
  }
}
