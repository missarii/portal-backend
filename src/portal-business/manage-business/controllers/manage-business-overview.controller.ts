import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ManageBusinessOverviewResponseDto } from '../dto/manage-business-overview-response.dto';
import { UpdateOverviewBusinessInformationDto } from '../dto/update-overview-business-information.dto';
import { UpdateOverviewContactPersonDto } from '../dto/update-overview-contact-person.dto';
import { UpdateOverviewDescriptionDto } from '../dto/update-overview-description.dto';
import { UpdateOverviewDesignationDto } from '../dto/update-overview-designation.dto';
import { UpdateOverviewMainCategoryDto } from '../dto/update-overview-main-category.dto';
import { UpdateOverviewNameDto } from '../dto/update-overview-name.dto';
import { UpdateOverviewOnlinePresenceDto } from '../dto/update-overview-online-presence.dto';
import { UpdateOverviewPhoneChannelDto } from '../dto/update-overview-phone-channel.dto';
import { UpdateOverviewRelatedCategoryDto } from '../dto/update-overview-related-category.dto';
import { ManageBusinessOverviewService } from '../services/manage-business-overview.service';

@ApiTags('Portal Business — Manage Business Overview')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/overview')
export class ManageBusinessOverviewController {
  constructor(
    private readonly overviewService: ManageBusinessOverviewService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get Business Overview for a registration-completed listing',
  })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  getOverview(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.getOverview(req.user.id, businessId);
  }

  @Post('update-name')
  @ApiOperation({ summary: 'Update business name (max 50 characters)' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateName(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewNameDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateName(req.user.id, businessId, dto);
  }

  @Post('update-profile')
  @ApiOperation({ summary: 'Upload profile image (max 5MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  updateProfile(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateProfile(req.user.id, businessId, file);
  }

  @Post('update-cover')
  @ApiOperation({ summary: 'Upload cover image (max 5MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  updateCover(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateCover(req.user.id, businessId, file);
  }

  @Post('update-description')
  @ApiOperation({ summary: 'Update business description' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateDescription(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewDescriptionDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateDescription(req.user.id, businessId, dto);
  }

  @Post('update-main-category')
  @ApiOperation({ summary: 'Update main category (active L1)' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateMainCategory(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewMainCategoryDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateMainCategory(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-related-category')
  @ApiOperation({
    summary: 'Replace related categories (active L2/L3, replace-all)',
  })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateRelatedCategory(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewRelatedCategoryDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateRelatedCategories(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-contact-person')
  @ApiOperation({ summary: 'Update contact person name (max 100 characters)' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateContactPerson(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewContactPersonDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateContactPerson(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-designation')
  @ApiOperation({ summary: 'Update contact designation' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateDesignation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewDesignationDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateDesignation(req.user.id, businessId, dto);
  }

  @Post('add-landline')
  @ApiOperation({ summary: 'Add or update landline number (no OTP)' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  addLandline(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewPhoneChannelDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.addLandline(req.user.id, businessId, dto);
  }

  @Post('add-fax')
  @ApiOperation({ summary: 'Add or update fax number (no OTP)' })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  addFax(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewPhoneChannelDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.addFax(req.user.id, businessId, dto);
  }

  @Post('update-business-information')
  @ApiOperation({
    summary:
      'Update business information (owner, established year, employees, registration, languages)',
  })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateBusinessInformation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewBusinessInformationDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateBusinessInformation(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('update-online-presence')
  @ApiOperation({
    summary:
      'Update online presence (website, Facebook, Instagram, YouTube, TikTok, X, LinkedIn)',
  })
  @ApiOkResponse({ type: ManageBusinessOverviewResponseDto })
  updateOnlinePresence(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateOverviewOnlinePresenceDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.overviewService.updateOnlinePresence(
      req.user.id,
      businessId,
      dto,
    );
  }
}
