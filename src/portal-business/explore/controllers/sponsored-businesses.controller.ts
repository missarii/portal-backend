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
import { SponsoredBusinessesService } from '../services/sponsored-businesses.service';

@ApiTags('Portal Business — Explore')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/explore/sponsored')
export class SponsoredBusinessesController {
  constructor(
    private readonly sponsoredBusinessesService: SponsoredBusinessesService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List sponsored Portal Business listings (APPROVED; sponsorship rules TBD)',
  })
  @ApiOkResponse({ type: ExploreBusinessListResponseDto })
  list(
    @Query() query: ExplorePageQueryDto,
    @Req() req: { user?: { id: string } | null },
  ): Promise<ExploreBusinessListResponseDto> {
    return this.sponsoredBusinessesService.list(query, req.user?.id);
  }
}
