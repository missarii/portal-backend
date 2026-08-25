import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { ExploreBusinessListResponseDto } from '../dto/explore-business-card-response.dto';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { RecommendedBusinessesService } from '../services/recommended-businesses.service';

@ApiTags('Portal Business — Explore')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/explore/recommended')
export class RecommendedBusinessesController {
  constructor(
    private readonly recommendedBusinessesService: RecommendedBusinessesService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List recommended Portal Business listings (APPROVED; ranking TBD)',
  })
  @ApiOkResponse({ type: ExploreBusinessListResponseDto })
  list(
    @Query() query: ExplorePageQueryDto,
    @Req() req: { user?: { id: string } | null },
  ): Promise<ExploreBusinessListResponseDto> {
    return this.recommendedBusinessesService.list(query, req.user?.id);
  }
}
