import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { ManageBusinessLocationHoursResponseDto } from '../dto/manage-business-location-hours-response.dto';
import { UpdateLocationHoursAddressDto } from '../dto/update-location-hours-address.dto';
import { UpdateLocationHoursMapDto } from '../dto/update-location-hours-map.dto';
import { UpdateLocationHoursDto } from '../dto/update-location-hours.dto';
import { ManageBusinessLocationHoursService } from '../services/manage-business-location-hours.service';

@ApiTags('Portal Business — Manage Business Location & Hours')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/location-and-hours')
export class ManageBusinessLocationHoursController {
  constructor(
    private readonly locationHoursService: ManageBusinessLocationHoursService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get Location & Hours for a registration-completed listing',
  })
  @ApiOkResponse({ type: ManageBusinessLocationHoursResponseDto })
  getLocationAndHours(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    return this.locationHoursService.getLocationAndHours(
      req.user.id,
      businessId,
    );
  }

  @Post('update-address')
  @ApiOperation({ summary: 'Update business address (preserves map pin)' })
  @ApiOkResponse({ type: ManageBusinessLocationHoursResponseDto })
  updateAddress(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateLocationHoursAddressDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    return this.locationHoursService.updateAddress(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-location')
  @ApiOperation({ summary: 'Update map pin latitude/longitude' })
  @ApiOkResponse({ type: ManageBusinessLocationHoursResponseDto })
  updateLocation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateLocationHoursMapDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    return this.locationHoursService.updateLocation(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-hours')
  @ApiOperation({ summary: 'Replace weekly business hours' })
  @ApiOkResponse({ type: ManageBusinessLocationHoursResponseDto })
  updateHours(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateLocationHoursDto,
  ): Promise<ManageBusinessLocationHoursResponseDto> {
    return this.locationHoursService.updateHours(req.user.id, businessId, dto);
  }
}
