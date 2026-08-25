import {
  Body,
  Controller,
  Get,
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
import { ListFacilityCatalogQueryDto } from '../dto/list-facility-catalog-query.dto';
import {
  BusinessFacilityCatalogResponseDto,
  ManageBusinessServiceAreaFacilitiesResponseDto,
} from '../dto/manage-business-service-area-facilities-response.dto';
import { UpdateFacilitiesDto } from '../dto/update-facilities.dto';
import { UpdateServiceAreaDto } from '../dto/update-service-area.dto';
import { ManageBusinessServiceAreaFacilitiesService } from '../services/manage-business-service-area-facilities.service';

@ApiTags('Portal Business — Manage Business Service Area & Facilities')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller(
  'portal-business/manage-business/:businessId/service-area-and-facilities',
)
export class ManageBusinessServiceAreaFacilitiesController {
  constructor(
    private readonly serviceAreaFacilitiesService: ManageBusinessServiceAreaFacilitiesService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Get Service Area & Facilities for a registration-completed listing',
  })
  @ApiOkResponse({ type: ManageBusinessServiceAreaFacilitiesResponseDto })
  getServiceAreaAndFacilities(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    return this.serviceAreaFacilitiesService.getServiceAreaAndFacilities(
      req.user.id,
      businessId,
    );
  }

  @Post('update-service-area')
  @ApiOperation({
    summary: 'Replace all-island flag and selected service areas',
  })
  @ApiOkResponse({ type: ManageBusinessServiceAreaFacilitiesResponseDto })
  updateServiceArea(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateServiceAreaDto,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    return this.serviceAreaFacilitiesService.updateServiceArea(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Get('facility-catalog')
  @ApiOperation({
    summary: 'List active facilities/amenities master catalog for the picker',
  })
  @ApiOkResponse({ type: BusinessFacilityCatalogResponseDto })
  getFacilityCatalog(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Query() query: ListFacilityCatalogQueryDto,
  ): Promise<BusinessFacilityCatalogResponseDto> {
    return this.serviceAreaFacilitiesService.getFacilityCatalog(
      req.user.id,
      businessId,
      query.q,
    );
  }

  @Post('update-facilities')
  @ApiOperation({ summary: 'Replace selected facilities for the business' })
  @ApiOkResponse({ type: ManageBusinessServiceAreaFacilitiesResponseDto })
  updateFacilities(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateFacilitiesDto,
  ): Promise<ManageBusinessServiceAreaFacilitiesResponseDto> {
    return this.serviceAreaFacilitiesService.updateFacilities(
      req.user.id,
      businessId,
      dto,
    );
  }
}
