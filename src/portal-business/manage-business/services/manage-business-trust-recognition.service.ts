import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateAwardDto } from '../dto/create-award.dto';
import { CreateCertificateDto } from '../dto/create-certificate.dto';
import { CreateProfessionalAssociationDto } from '../dto/create-professional-association.dto';
import {
  ManageBusinessTrustRecognitionRecord,
  ManageBusinessTrustRecognitionResponseDto,
  manageBusinessTrustRecognitionSelect,
} from '../dto/manage-business-trust-recognition-response.dto';
import { UpdateAwardDto } from '../dto/update-award.dto';
import { UpdateCertificateDto } from '../dto/update-certificate.dto';
import { UpdateProfessionalAssociationDto } from '../dto/update-professional-association.dto';

@Injectable()
export class ManageBusinessTrustRecognitionService {
  private readonly logger = new Logger(
    ManageBusinessTrustRecognitionService.name,
  );
  private readonly maxBytes = 5 * 1024 * 1024; // 5MB
  private readonly allowedImageMimeTypes = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ]);

  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
  ) {}

  async getTrustAndRecognition(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const row = await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    return ManageBusinessTrustRecognitionResponseDto.fromPrisma(row);
  }

  async createAward(
    ownerUserId: string,
    businessId: string,
    dto: CreateAwardDto,
    file: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    this.assertRequiredImage(file, 'Award photo is required');

    const title = this.requireTrimmed(dto.title, 'title is required');
    const awardedBy = this.requireTrimmed(
      dto.awardedBy,
      'awardedBy is required',
    );
    this.assertMonthYear(dto.month, dto.year);

    const photoUrl = await this.s3.uploadPortalBusinessAward(
      file,
      business.businessId,
    );
    const sortOrder = await this.nextSortOrder(
      this.prisma.businessAward,
      business.id,
    );

    try {
      await this.prisma.businessAward.create({
        data: {
          businessId: business.id,
          title,
          awardedBy,
          month: dto.month,
          year: dto.year,
          photoUrl,
          sortOrder,
        },
      });
    } catch (error) {
      await this.safeDeleteFile(photoUrl);
      throw error;
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async updateAward(
    ownerUserId: string,
    businessId: string,
    awardId: string,
    dto: UpdateAwardDto,
    file?: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const award = await this.prisma.businessAward.findFirst({
      where: { id: awardId, businessId: business.id },
      select: { id: true, photoUrl: true },
    });
    if (!award) {
      throw new NotFoundException(`Award "${awardId}" not found`);
    }

    const data: {
      title?: string;
      awardedBy?: string;
      month?: number;
      year?: number;
      photoUrl?: string;
    } = {};

    if (dto.title !== undefined) {
      data.title = this.requireTrimmed(dto.title, 'title is required');
    }
    if (dto.awardedBy !== undefined) {
      data.awardedBy = this.requireTrimmed(
        dto.awardedBy,
        'awardedBy is required',
      );
    }
    if (dto.month !== undefined || dto.year !== undefined) {
      const month = dto.month ?? undefined;
      const year = dto.year ?? undefined;
      if (month === undefined || year === undefined) {
        throw new BadRequestException('month and year are required together');
      }
      this.assertMonthYear(month, year);
      data.month = month;
      data.year = year;
    }

    let uploadedUrl: string | undefined;
    if (file) {
      this.assertOptionalImage(file);
      uploadedUrl = await this.s3.uploadPortalBusinessAward(
        file,
        business.businessId,
      );
      data.photoUrl = uploadedUrl;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No award fields to update');
    }

    try {
      await this.prisma.businessAward.update({
        where: { id: award.id },
        data,
      });
    } catch (error) {
      if (uploadedUrl) {
        await this.safeDeleteFile(uploadedUrl);
      }
      throw error;
    }

    if (uploadedUrl && award.photoUrl) {
      await this.safeDeleteFile(award.photoUrl);
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async deleteAward(
    ownerUserId: string,
    businessId: string,
    awardId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const award = await this.prisma.businessAward.findFirst({
      where: { id: awardId, businessId: business.id },
      select: { id: true, photoUrl: true },
    });
    if (!award) {
      throw new NotFoundException(`Award "${awardId}" not found`);
    }

    await this.prisma.businessAward.delete({ where: { id: award.id } });
    if (award.photoUrl) {
      await this.safeDeleteFile(award.photoUrl);
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async createCertificate(
    ownerUserId: string,
    businessId: string,
    dto: CreateCertificateDto,
    file: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    this.assertRequiredImage(file, 'Certificate photo is required');

    const title = this.requireTrimmed(dto.title, 'title is required');
    const certifiedBy = this.requireTrimmed(
      dto.certifiedBy,
      'certifiedBy is required',
    );
    this.assertMonthYear(dto.month, dto.year);

    const photoUrl = await this.s3.uploadPortalBusinessCertificate(
      file,
      business.businessId,
    );
    const sortOrder = await this.nextSortOrder(
      this.prisma.businessCertificate,
      business.id,
    );

    try {
      await this.prisma.businessCertificate.create({
        data: {
          businessId: business.id,
          title,
          certifiedBy,
          month: dto.month,
          year: dto.year,
          photoUrl,
          sortOrder,
        },
      });
    } catch (error) {
      await this.safeDeleteFile(photoUrl);
      throw error;
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async updateCertificate(
    ownerUserId: string,
    businessId: string,
    certificateId: string,
    dto: UpdateCertificateDto,
    file?: Express.Multer.File,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const certificate = await this.prisma.businessCertificate.findFirst({
      where: { id: certificateId, businessId: business.id },
      select: { id: true, photoUrl: true },
    });
    if (!certificate) {
      throw new NotFoundException(`Certificate "${certificateId}" not found`);
    }

    const data: {
      title?: string;
      certifiedBy?: string;
      month?: number;
      year?: number;
      photoUrl?: string;
    } = {};

    if (dto.title !== undefined) {
      data.title = this.requireTrimmed(dto.title, 'title is required');
    }
    if (dto.certifiedBy !== undefined) {
      data.certifiedBy = this.requireTrimmed(
        dto.certifiedBy,
        'certifiedBy is required',
      );
    }
    if (dto.month !== undefined || dto.year !== undefined) {
      const month = dto.month ?? undefined;
      const year = dto.year ?? undefined;
      if (month === undefined || year === undefined) {
        throw new BadRequestException('month and year are required together');
      }
      this.assertMonthYear(month, year);
      data.month = month;
      data.year = year;
    }

    let uploadedUrl: string | undefined;
    if (file) {
      this.assertOptionalImage(file);
      uploadedUrl = await this.s3.uploadPortalBusinessCertificate(
        file,
        business.businessId,
      );
      data.photoUrl = uploadedUrl;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No certificate fields to update');
    }

    try {
      await this.prisma.businessCertificate.update({
        where: { id: certificate.id },
        data,
      });
    } catch (error) {
      if (uploadedUrl) {
        await this.safeDeleteFile(uploadedUrl);
      }
      throw error;
    }

    if (uploadedUrl && certificate.photoUrl) {
      await this.safeDeleteFile(certificate.photoUrl);
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async deleteCertificate(
    ownerUserId: string,
    businessId: string,
    certificateId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const certificate = await this.prisma.businessCertificate.findFirst({
      where: { id: certificateId, businessId: business.id },
      select: { id: true, photoUrl: true },
    });
    if (!certificate) {
      throw new NotFoundException(`Certificate "${certificateId}" not found`);
    }

    await this.prisma.businessCertificate.delete({
      where: { id: certificate.id },
    });
    if (certificate.photoUrl) {
      await this.safeDeleteFile(certificate.photoUrl);
    }

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async createProfessionalAssociation(
    ownerUserId: string,
    businessId: string,
    dto: CreateProfessionalAssociationDto,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const name = this.requireTrimmed(dto.name, 'name is required');
    const sortOrder = await this.nextSortOrder(
      this.prisma.businessProfessionalAssociation,
      business.id,
    );

    await this.prisma.businessProfessionalAssociation.create({
      data: {
        businessId: business.id,
        name,
        sortOrder,
      },
    });

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async updateProfessionalAssociation(
    ownerUserId: string,
    businessId: string,
    associationId: string,
    dto: UpdateProfessionalAssociationDto,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const association =
      await this.prisma.businessProfessionalAssociation.findFirst({
        where: { id: associationId, businessId: business.id },
        select: { id: true },
      });
    if (!association) {
      throw new NotFoundException(
        `Professional association "${associationId}" not found`,
      );
    }

    const name = this.requireTrimmed(dto.name, 'name is required');
    await this.prisma.businessProfessionalAssociation.update({
      where: { id: association.id },
      data: { name },
    });

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  async deleteProfessionalAssociation(
    ownerUserId: string,
    businessId: string,
    associationId: string,
  ): Promise<ManageBusinessTrustRecognitionResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const association =
      await this.prisma.businessProfessionalAssociation.findFirst({
        where: { id: associationId, businessId: business.id },
        select: { id: true },
      });
    if (!association) {
      throw new NotFoundException(
        `Professional association "${associationId}" not found`,
      );
    }

    await this.prisma.businessProfessionalAssociation.delete({
      where: { id: association.id },
    });

    return this.getTrustAndRecognition(ownerUserId, businessId);
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessTrustRecognitionRecord> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessTrustRecognitionSelect,
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }

  private async nextSortOrder(
    model: {
      aggregate: (args: {
        where: { businessId: string };
        _max: { sortOrder: true };
      }) => Promise<{ _max: { sortOrder: number | null } }>;
    },
    businessInternalId: string,
  ): Promise<number> {
    const agg = await model.aggregate({
      where: { businessId: businessInternalId },
      _max: { sortOrder: true },
    });
    return (agg._max.sortOrder ?? -1) + 1;
  }

  private requireTrimmed(value: string, message: string): string {
    const trimmed = (value ?? '').trim();
    if (!trimmed) {
      throw new BadRequestException(message);
    }
    return trimmed;
  }

  private assertMonthYear(month: number, year: number): void {
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new BadRequestException('month must be between 1 and 12');
    }
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      throw new BadRequestException('year must be a valid four-digit year');
    }
  }

  private assertRequiredImage(
    file: Express.Multer.File | undefined,
    message: string,
  ): asserts file is Express.Multer.File {
    if (!file) {
      throw new BadRequestException(message);
    }
    this.assertOptionalImage(file);
  }

  private assertOptionalImage(file: Express.Multer.File): void {
    if (file.size > this.maxBytes) {
      throw new BadRequestException('File size must be under 5MB');
    }
    if (!this.allowedImageMimeTypes.has(file.mimetype)) {
      throw new BadRequestException(
        'Invalid file type. Only JPEG, PNG, and WEBP images are allowed',
      );
    }
  }

  private async safeDeleteFile(urlOrKey: string): Promise<void> {
    try {
      await this.s3.deleteFile(urlOrKey);
    } catch (error) {
      this.logger.warn(
        `Failed to delete file ${urlOrKey}: ${(error as Error).message}`,
      );
    }
  }
}
