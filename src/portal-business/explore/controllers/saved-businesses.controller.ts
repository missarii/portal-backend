import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ExploreBusinessListResponseDto } from '../dto/explore-business-card-response.dto';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { ExploreSaveResponseDto } from '../dto/explore-save-response.dto';
import { SavedBusinessesService } from '../services/saved-businesses.service';

@ApiTags('Portal Business — Explore')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/explore/saved')
export class SavedBusinessesController {
  constructor(
    private readonly savedBusinessesService: SavedBusinessesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "List the buyer's saved APPROVED Portal Business listings",
  })
  @ApiOkResponse({ type: ExploreBusinessListResponseDto })
  list(
    @Req() req: { user: { id: string } },
    @Query() query: ExplorePageQueryDto,
  ): Promise<ExploreBusinessListResponseDto> {
    return this.savedBusinessesService.list(req.user.id, query);
  }

  @Post(':businessId')
  @ApiOperation({
    summary: 'Save an APPROVED listing (idempotent)',
  })
  @ApiOkResponse({ type: ExploreSaveResponseDto })
  save(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ExploreSaveResponseDto> {
    return this.savedBusinessesService.save(req.user.id, businessId);
  }

  @Delete(':businessId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Unsave a listing (idempotent)',
  })
  @ApiOkResponse({ type: ExploreSaveResponseDto })
  unsave(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ExploreSaveResponseDto> {
    return this.savedBusinessesService.unsave(req.user.id, businessId);
  }
}
