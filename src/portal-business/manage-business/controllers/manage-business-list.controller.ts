import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ManageBusinessListResponseDto } from '../dto/manage-business-list-response.dto';
import { ManageBusinessListService } from '../services/manage-business-list.service';

@ApiTags('Portal Business — Manage Business')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business')
export class ManageBusinessListController {
  constructor(
    private readonly manageBusinessListService: ManageBusinessListService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'List registration-completed Portal Business listings for the buyer (no drafts)',
  })
  @ApiOkResponse({ type: ManageBusinessListResponseDto })
  list(
    @Req() req: { user: { id: string } },
  ): Promise<ManageBusinessListResponseDto> {
    return this.manageBusinessListService.listOwned(req.user.id);
  }
}
