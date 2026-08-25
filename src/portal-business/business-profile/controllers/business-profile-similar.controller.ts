import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { ExploreBusinessListResponseDto } from '../../explore/dto/explore-business-card-response.dto';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import { BusinessProfileSimilarService } from '../services/business-profile-similar.service';

@ApiTags('Portal Business — Profile')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/profile/:businessId/similar')
export class BusinessProfileSimilarController {
  constructor(
    private readonly similarService: BusinessProfileSimilarService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List similar APPROVED businesses in the same main category',
  })
  @ApiOkResponse({ type: ExploreBusinessListResponseDto })
  list(
    @Param('businessId') businessId: string,
    @Query() query: ProfilePageQueryDto,
    @Req() req: { user?: { id: string } | null },
  ): Promise<ExploreBusinessListResponseDto> {
    return this.similarService.list(businessId, query, req.user?.id);
  }
}
