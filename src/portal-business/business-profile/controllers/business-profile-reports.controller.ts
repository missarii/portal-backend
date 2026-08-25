import { Body, Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import {
  BusinessReportResponseDto,
  CreateBusinessReportDto,
} from '../dto/create-business-report.dto';
import { BusinessProfileReportsService } from '../services/business-profile-reports.service';

@ApiTags('Portal Business — Profile')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/profile/:businessId/reports')
export class BusinessProfileReportsController {
  constructor(
    private readonly reportsService: BusinessProfileReportsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Report this business (one report per user)' })
  @ApiOkResponse({ type: BusinessReportResponseDto })
  create(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateBusinessReportDto,
  ): Promise<BusinessReportResponseDto> {
    return this.reportsService.create(req.user.id, businessId, dto);
  }
}
