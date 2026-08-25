import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BusinessListingStatus, Prisma } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { DeleteGalleryImagesDto } from '../dto/delete-gallery-images.dto';
import {
  GallerySource,
  ListGalleryQueryDto,
} from '../dto/list-gallery-query.dto';
import {
  BusinessGalleryImageRecord,
  businessGalleryImageSelect,
  GalleryCountsDto,
  ManageBusinessGalleryDeleteResponseDto,
  ManageBusinessGalleryListResponseDto,
  ManageBusinessGalleryUploadResponseDto,
  OWNER_GALLERY_LIMIT,
} from '../dto/manage-business-gallery-response.dto';

@Injectable()
export class ManageBusinessGalleryService {
  private readonly logger = new Logger(ManageBusinessGalleryService.name);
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

  async list(
    ownerUserId: string,
    businessId: string,
    query: ListGalleryQueryDto,
  ): Promise<ManageBusinessGalleryListResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const source = query.source ?? GallerySource.ALL;
    const where = this.sourceWhere(business.id, business.ownerUserId, source);

    const [rows, total, counts] = await Promise.all([
      this.prisma.businessGalleryImage.findMany({
        where,
        select: businessGalleryImageSelect,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.businessGalleryImage.count({ where }),
      this.countBySource(business.id, business.ownerUserId),
    ]);

    return ManageBusinessGalleryListResponseDto.fromPrisma({
      rows,
      ownerUserId: business.ownerUserId,
      counts,
      page,
      limit,
      total,
    });
  }

  async upload(
    ownerUserId: string,
    businessId: string,
    file: Express.Multer.File,
  ): Promise<ManageBusinessGalleryUploadResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    this.assertRequiredImage(file);

    const ownerCount = await this.prisma.businessGalleryImage.count({
      where: {
        businessId: business.id,
        uploadedByUserId: business.ownerUserId,
      },
    });
    if (ownerCount >= OWNER_GALLERY_LIMIT) {
      throw new BadRequestException(
        `Business owner can upload at most ${OWNER_GALLERY_LIMIT} gallery images`,
      );
    }

    const url = await this.s3.uploadPortalBusinessGallery(
      file,
      business.businessId,
    );

    let row: BusinessGalleryImageRecord;
    try {
      row = await this.prisma.businessGalleryImage.create({
        data: {
          businessId: business.id,
          uploadedByUserId: business.ownerUserId,
          url,
        },
        select: businessGalleryImageSelect,
      });
    } catch (error) {
      await this.safeDeleteFile(url);
      throw error;
    }

    const counts = await this.countBySource(business.id, business.ownerUserId);
    return ManageBusinessGalleryUploadResponseDto.fromPrisma(
      row,
      business.ownerUserId,
      counts,
    );
  }

  async delete(
    ownerUserId: string,
    businessId: string,
    dto: DeleteGalleryImagesDto,
  ): Promise<ManageBusinessGalleryDeleteResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const uniqueIds = [...new Set(dto.imageIds)];
    const images = await this.prisma.businessGalleryImage.findMany({
      where: {
        id: { in: uniqueIds },
        businessId: business.id,
      },
      select: { id: true, url: true },
    });

    if (images.length !== uniqueIds.length) {
      throw new BadRequestException(
        'One or more gallery images were not found for this business',
      );
    }

    for (const image of images) {
      await this.safeDeleteFile(image.url);
    }

    const { count: deletedCount } =
      await this.prisma.businessGalleryImage.deleteMany({
        where: {
          id: { in: uniqueIds },
          businessId: business.id,
        },
      });

    const counts = await this.countBySource(business.id, business.ownerUserId);
    return ManageBusinessGalleryDeleteResponseDto.create(deletedCount, counts);
  }

  private sourceWhere(
    businessInternalId: string,
    ownerUserId: string,
    source: GallerySource,
  ): Prisma.BusinessGalleryImageWhereInput {
    if (source === GallerySource.OWNER) {
      return { businessId: businessInternalId, uploadedByUserId: ownerUserId };
    }
    if (source === GallerySource.USERS) {
      return {
        businessId: businessInternalId,
        uploadedByUserId: { not: ownerUserId },
      };
    }
    return { businessId: businessInternalId };
  }

  private async countBySource(
    businessInternalId: string,
    ownerUserId: string,
  ): Promise<GalleryCountsDto> {
    const [all, owner] = await Promise.all([
      this.prisma.businessGalleryImage.count({
        where: { businessId: businessInternalId },
      }),
      this.prisma.businessGalleryImage.count({
        where: {
          businessId: businessInternalId,
          uploadedByUserId: ownerUserId,
        },
      }),
    ]);
    const counts = new GalleryCountsDto();
    counts.all = all;
    counts.owner = owner;
    counts.users = all - owner;
    return counts;
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<{ id: string; businessId: string; ownerUserId: string }> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: { id: true, businessId: true, ownerUserId: true },
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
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
