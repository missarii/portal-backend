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
import { CreateAwardDto } from '../dto/create-award.dto';
import { CreateCertificateDto } from '../dto/create-certificate.dto';
import { CreateProfessionalAssociationDto } from '../dto/create-professional-association.dto';
import { ManageBusinessTrustRecognitionResponseDto } from '../dto/manage-business-trust-recognition-response.dto';
import { UpdateAwardDto } from '../dto/update-award.dto';
import { UpdateCertificateDto } from '../dto/update-certificate.dto';
import { UpdateProfessionalAssociationDto } from '../dto/update-professional-association.dto';
import { ManageBusinessTrustRecognitionService } from '../services/manage-business-trust-recognition.service';

@ApiTags('Portal Business — Manage Business Trust & Recognition')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/trust-and-recognition')
export class ManageBusinessTrustRecognitionController {
  constructor(
    private readonly trustRecognitionService: ManageBusinessTrustRecognitionService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Get Trust & Recognition (awards, certificates, professional associations)',
  })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  getTrustAndRecognition(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.getTrustAndRecognition(
      req.user.id,
      businessId,
    );
  }

  @Post('awards')
  @ApiOperation({ summary: 'Create an award (photo required, max 5MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['title', 'awardedBy', 'month', 'year', 'file'],
      properties: {
        title: { type: 'string', maxLength: 50 },
        awardedBy: { type: 'string', maxLength: 30 },
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  createAward(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateAwardDto,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.createAward(
      req.user.id,
      businessId,
      dto,
      file,
    );
  }

  @Post('awards/:awardId/update')
  @ApiOperation({
    summary: 'Update an award (replacement photo optional, max 5MB)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 50 },
        awardedBy: { type: 'string', maxLength: 30 },
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  updateAward(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('awardId') awardId: string,
    @Body() dto: UpdateAwardDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.updateAward(
      req.user.id,
      businessId,
      awardId,
      dto,
      file,
    );
  }

  @Post('awards/:awardId/delete')
  @ApiOperation({ summary: 'Delete an award and its photo' })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  deleteAward(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('awardId') awardId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.deleteAward(
      req.user.id,
      businessId,
      awardId,
    );
  }

  @Post('certificates')
  @ApiOperation({ summary: 'Create a certificate (photo required, max 5MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['title', 'certifiedBy', 'month', 'year', 'file'],
      properties: {
        title: { type: 'string', maxLength: 30 },
        certifiedBy: { type: 'string', maxLength: 130 },
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  createCertificate(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateCertificateDto,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.createCertificate(
      req.user.id,
      businessId,
      dto,
      file,
    );
  }

  @Post('certificates/:certificateId/update')
  @ApiOperation({
    summary: 'Update a certificate (replacement photo optional, max 5MB)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 30 },
        certifiedBy: { type: 'string', maxLength: 130 },
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  updateCertificate(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('certificateId') certificateId: string,
    @Body() dto: UpdateCertificateDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.updateCertificate(
      req.user.id,
      businessId,
      certificateId,
      dto,
      file,
    );
  }

  @Post('certificates/:certificateId/delete')
  @ApiOperation({ summary: 'Delete a certificate and its photo' })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  deleteCertificate(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('certificateId') certificateId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.deleteCertificate(
      req.user.id,
      businessId,
      certificateId,
    );
  }

  @Post('professional-associations')
  @ApiOperation({ summary: 'Create a professional association' })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  createProfessionalAssociation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateProfessionalAssociationDto,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.createProfessionalAssociation(
      req.user.id,
      businessId,
      dto,
    );
  }

  @Post('professional-associations/:associationId/update')
  @ApiOperation({ summary: 'Update a professional association name' })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  updateProfessionalAssociation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('associationId') associationId: string,
    @Body() dto: UpdateProfessionalAssociationDto,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.updateProfessionalAssociation(
      req.user.id,
      businessId,
      associationId,
      dto,
    );
  }

  @Post('professional-associations/:associationId/delete')
  @ApiOperation({ summary: 'Delete a professional association' })
  @ApiOkResponse({ type: ManageBusinessTrustRecognitionResponseDto })
  deleteProfessionalAssociation(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('associationId') associationId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    return this.trustRecognitionService.deleteProfessionalAssociation(
      req.user.id,
      businessId,
      associationId,
    );
  }
}
