import { Controller, Get, Param, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { BusinessProfileResponseDto } from '../dto/business-profile-response.dto';
import { BusinessProfileService } from '../services/business-profile.service';

@ApiTags('Portal Business — Profile')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('portal-business/profile')
export class BusinessProfileController {
  constructor(private readonly profileService: BusinessProfileService) {}

  @Get(':businessId')
  @ApiOperation({
    summary: 'Get public Portal Business profile (APPROVED listings only)',
  })
  @ApiOkResponse({ type: BusinessProfileResponseDto })
  getProfile(
    @Param('businessId') businessId: string,
    @Req() req: { user?: { id: string } | null },
  ): Promise<BusinessProfileResponseDto> {
    return this.profileService.getProfile(businessId, req.user?.id);
  }
}
