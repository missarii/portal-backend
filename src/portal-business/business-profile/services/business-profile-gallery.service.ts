import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  ProfileGalleryImageRecord,
  ProfileGalleryItemDto,
  USER_GALLERY_LIMIT,
  profileGalleryImageSelect,
} from '../dto/profile-gallery-item.dto';
import {
  ListProfileGalleryQueryDto,
  ProfileGalleryListResponseDto,
  ProfileGallerySource,
  ProfileGalleryUploadResponseDto,
} from '../dto/profile-gallery-response.dto';
import { BusinessProfileListingService } from './business-profile-listing.service';

@Injectable()
export class BusinessProfileGalleryService {
  private readonly logger = new Logger(BusinessProfileGalleryService.name);
  private readonly maxBytes = 5 * 1024 * 1024;
  private readonly allowedImageMimeTypes = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ]);

  constructor(
    private readonly prisma: PrismaService,
    private readonly listing: BusinessProfileListingService,
    private readonly s3: S3Service,
  ) {}

  async list(
    businessId: string,
    query: ListProfileGalleryQueryDto,
  ): Promise<ProfileGalleryListResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const source = query.source ?? ProfileGallerySource.ALL;
    const where = this.sourceWhere(business.id, business.ownerUserId, source);

    const [rows, total, counts] = await Promise.all([
      this.prisma.businessGalleryImage.findMany({
        where,
        select: profileGalleryImageSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.businessGalleryImage.count({ where }),
      this.countBySource(business.id, business.ownerUserId),
    ]);

    return ProfileGalleryListResponseDto.create(
      rows.map((row) =>
        ProfileGalleryItemDto.fromPrisma(row, business.ownerUserId),
      ),
      counts,
      page,
      limit,
      total,
    );
  }

  async upload(
    userId: string,
    businessId: string,
    file: Express.Multer.File,
  ): Promise<ProfileGalleryUploadResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    this.assertRequiredImage(file);

    const userCount = await this.prisma.businessGalleryImage.count({
      where: {
        businessId: business.id,
        uploadedByUserId: userId,
      },
    });
    if (userCount >= USER_GALLERY_LIMIT) {
      throw new BadRequestException(
        `You can upload at most ${USER_GALLERY_LIMIT} photos to this gallery`,
      );
    }

    const url = await this.s3.uploadPortalBusinessGallery(
      file,
      business.businessId,
    );

    let row: ProfileGalleryImageRecord;
    try {
      row = await this.prisma.businessGalleryImage.create({
        data: {
          businessId: business.id,
          uploadedByUserId: userId,
          url,
        },
        select: profileGalleryImageSelect,
      });
    } catch (error) {
      await this.safeDeleteFile(url);
      throw error;
    }

    const counts = await this.countBySource(business.id, business.ownerUserId);
    return ProfileGalleryUploadResponseDto.create(
      ProfileGalleryItemDto.fromPrisma(row, business.ownerUserId),
      counts,
    );
  }

  async countBySource(internalId: string, ownerUserId: string) {
    const [all, owner] = await Promise.all([
      this.prisma.businessGalleryImage.count({
        where: { businessId: internalId },
      }),
      this.prisma.businessGalleryImage.count({
        where: {
          businessId: internalId,
          uploadedByUserId: ownerUserId,
        },
      }),
    ]);
    return { all, owner, users: all - owner };
  }

  private sourceWhere(
    internalId: string,
    ownerUserId: string,
    source: ProfileGallerySource,
  ): Prisma.BusinessGalleryImageWhereInput {
    if (source === ProfileGallerySource.OWNER) {
      return { businessId: internalId, uploadedByUserId: ownerUserId };
    }
    if (source === ProfileGallerySource.USERS) {
      return {
        businessId: internalId,
        uploadedByUserId: { not: ownerUserId },
      };
    }
    return { businessId: internalId };
  }

  private assertRequiredImage(
    file: Express.Multer.File | undefined,
  ): asserts file is Express.Multer.File {
    if (!file) {
      throw new BadRequestException('Gallery image is required');
    }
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
