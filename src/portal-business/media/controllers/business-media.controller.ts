import {
  Controller,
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
import { BusinessMediaUploadResponseDto } from '../dto/business-media-response.dto';
import {
  BusinessMediaKind,
  UploadBusinessMediaDto,
} from '../dto/upload-business-media.dto';
import { BusinessMediaService } from '../services/business-media.service';

@ApiTags('Portal Business — Media')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/me/media')
export class BusinessMediaController {
  constructor(private readonly mediaService: BusinessMediaService) {}

  @Post()
  @ApiOperation({
    summary: 'Upload profile or cover image for a listing (max 5MB)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: BusinessMediaUploadResponseDto })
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
    @UploadedFile() file: Express.Multer.File,
    @Query() query: UploadBusinessMediaDto,
  ): Promise<BusinessMediaUploadResponseDto> {
    return this.mediaService.upload(
      file,
      req.user.id,
      query.businessId,
      query.kind ?? BusinessMediaKind.PROFILE,
    );
  }
}
