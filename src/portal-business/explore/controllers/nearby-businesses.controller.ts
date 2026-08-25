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
import { NearbyBusinessesService } from '../services/nearby-businesses.service';

@ApiTags('Portal Business — Explore')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/explore/nearby')
export class NearbyBusinessesController {
  constructor(
    private readonly nearbyBusinessesService: NearbyBusinessesService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List nearby Portal Business listings (APPROVED; radius filter TBD)',
  })
  @ApiOkResponse({ type: ExploreBusinessListResponseDto })
  list(
    @Query() query: ExplorePageQueryDto,
    @Req() req: { user?: { id: string } | null },
  ): Promise<ExploreBusinessListResponseDto> {
    return this.nearbyBusinessesService.list(query, req.user?.id);
  }
}
