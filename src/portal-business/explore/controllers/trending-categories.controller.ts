import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { ExploreTrendingCategoriesResponseDto } from '../dto/explore-trending-categories-response.dto';
import { TrendingCategoriesService } from '../services/trending-categories.service';

@ApiTags('Portal Business — Explore')
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/explore/trending-categories')
export class TrendingCategoriesController {
  constructor(
    private readonly trendingCategoriesService: TrendingCategoriesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List Home trending categories (active L1 with showOnHome)',
  })
  @ApiOkResponse({ type: ExploreTrendingCategoriesResponseDto })
  list(
    @Query() query: ExplorePageQueryDto,
  ): Promise<ExploreTrendingCategoriesResponseDto> {
    return this.trendingCategoriesService.list(query);
  }
}
