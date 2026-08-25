import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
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
import { CreateBusinessReviewDto } from '../dto/create-business-review.dto';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import {
  ProfileReviewEnvelopeDto,
  ProfileReviewsListResponseDto,
} from '../dto/profile-review-response.dto';
import { BusinessProfileReviewsService } from '../services/business-profile-reviews.service';

@ApiTags('Portal Business — Profile')
@Controller('portal-business/profile/:businessId/reviews')
export class BusinessProfileReviewsController {
  constructor(
    private readonly reviewsService: BusinessProfileReviewsService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'List published reviews for an APPROVED listing' })
  @ApiOkResponse({ type: ProfileReviewsListResponseDto })
  list(
    @Param('businessId') businessId: string,
    @Query() query: ProfilePageQueryDto,
    @Req() req: { user?: { id: string } | null },
  ): Promise<ProfileReviewsListResponseDto> {
    return this.reviewsService.list(businessId, query, req.user?.id);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Rate and review this business (one review per user)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ProfileReviewEnvelopeDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        rating: { type: 'integer', minimum: 1, maximum: 5 },
        body: { type: 'string' },
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: ['rating', 'body'],
    },
  })
  @UseInterceptors(FilesInterceptor('files', 3))
  create(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateBusinessReviewDto,
    @UploadedFiles() files: Express.Multer.File[],
  ): Promise<ProfileReviewEnvelopeDto> {
    return this.reviewsService.create(
      req.user.id,
      businessId,
      dto,
      files ?? [],
    );
  }

  @Post(':reviewId/helpful')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Toggle helpful on a published review' })
  @ApiOkResponse({ type: ProfileReviewEnvelopeDto })
  toggleHelpful(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('reviewId') reviewId: string,
  ): Promise<ProfileReviewEnvelopeDto> {
    return this.reviewsService.toggleHelpful(
      req.user.id,
      businessId,
      reviewId,
    );
  }
}
