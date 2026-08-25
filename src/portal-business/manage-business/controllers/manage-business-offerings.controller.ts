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
import { ListOfferingCatalogQueryDto } from '../dto/list-offering-catalog-query.dto';
import {
  BusinessOfferingCatalogResponseDto,
  ManageBusinessOfferingsResponseDto,
} from '../dto/manage-business-offerings-response.dto';
import { UpdateOfferingsDto } from '../dto/update-offerings.dto';
import { ManageBusinessOfferingsService } from '../services/manage-business-offerings.service';

@ApiTags('Portal Business — Manage Business Offerings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/offerings')
export class ManageBusinessOfferingsController {
  constructor(
    private readonly offeringsService: ManageBusinessOfferingsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get selected services and food features' })
  @ApiOkResponse({ type: ManageBusinessOfferingsResponseDto })
  getOfferings(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessOfferingsResponseDto> {
    return this.offeringsService.getOfferings(req.user.id, businessId);
  }

  @Get('catalog')
  @ApiOperation({ summary: 'List active offerings catalog for the picker' })
  @ApiOkResponse({ type: BusinessOfferingCatalogResponseDto })
  getCatalog(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Query() query: ListOfferingCatalogQueryDto,
  ): Promise<BusinessOfferingCatalogResponseDto> {
    return this.offeringsService.getCatalog(req.user.id, businessId, query);
  }

  @Post('update')
  @ApiOperation({ summary: 'Replace selected services and food features' })
  @ApiOkResponse({ type: ManageBusinessOfferingsResponseDto })
  updateOfferings(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOfferingsDto,
  ): Promise<ManageBusinessOfferingsResponseDto> {
    return this.offeringsService.updateOfferings(req.user.id, businessId, dto);
  }
}
