import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import {
  BusinessRegistrationResponseDto,
  BusinessRegistrationsListResponseDto,
} from '../dto/business-registration-response.dto';
import { SendContactOtpResponseDto } from '../dto/send-contact-otp-response.dto';
import { SendContactOtpDto } from '../dto/send-contact-otp.dto';
import { UpdateBusinessAddressDto } from '../dto/update-business-address.dto';
import { UpdateBusinessContactDto } from '../dto/update-business-contact.dto';
import { UpdateBusinessDetailsDto } from '../dto/update-business-details.dto';
import { VerifyContactOtpDto } from '../dto/verify-contact-otp.dto';
import { BusinessRegistrationService } from '../services/business-registration.service';

@ApiTags('Portal Business — Registration')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/registration')
export class BusinessRegistrationController {
  constructor(
    private readonly registrationService: BusinessRegistrationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List all Portal Business listings for the buyer' })
  @ApiOkResponse({ type: BusinessRegistrationsListResponseDto })
  list(
    @Req() req: { user: { id: string } },
  ): Promise<BusinessRegistrationsListResponseDto> {
    return this.registrationService.listRegistrations(req.user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new DRAFT Portal Business listing' })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  create(
    @Req() req: { user: { id: string } },
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.createRegistration(req.user.id);
  }

  @Get(':businessId')
  @ApiOperation({ summary: 'Get one owned listing by businessId' })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  getOne(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.getRegistration(req.user.id, businessId);
  }

  @Post(':businessId/business_details')
  @ApiOperation({ summary: 'Save business details + hours' })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  saveBusinessDetails(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateBusinessDetailsDto,
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.updateDetails(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post(':businessId/contact/send-otp')
  @ApiOperation({
    summary: 'Send OTP to verify a MOBILE or WHATSAPP contact number',
  })
  @ApiOkResponse({ type: SendContactOtpResponseDto })
  sendContactOtp(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: SendContactOtpDto,
  ): Promise<SendContactOtpResponseDto> {
    return this.registrationService.sendContactOtp(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post(':businessId/contact/verify-otp')
  @ApiOperation({
    summary: 'Verify OTP and attach verified channel to the draft listing',
  })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  verifyContactOtp(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: VerifyContactOtpDto,
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.verifyContactOtp(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post(':businessId/contact')
  @ApiOperation({ summary: 'Save contact person + verified channels' })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  saveContact(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateBusinessContactDto,
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.updateContact(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post(':businessId/address')
  @ApiOperation({
    summary: 'Save address and go live (APPROVED)',
  })
  @ApiOkResponse({ type: BusinessRegistrationResponseDto })
  saveAddress(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: UpdateBusinessAddressDto,
  ): Promise<BusinessRegistrationResponseDto> {
    return this.registrationService.updateAddress(
      req.user.id,
      businessId,
      dto,
    );
  }
}
