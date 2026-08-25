import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BusinessListingStatus } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { DeleteMenuImagesDto } from '../dto/delete-menu-images.dto';
import {
  BusinessMenuImageRecord,
  ManageBusinessMenuDeleteResponseDto,
  ManageBusinessMenuResponseDto,
  ManageBusinessMenuUploadResponseDto,
  OWNER_MENU_LIMIT,
  businessMenuImageSelect,
} from '../dto/manage-business-menu-response.dto';

@Injectable()
export class ManageBusinessMenuService {
  private readonly logger = new Logger(ManageBusinessMenuService.name);
  private readonly maxBytes = 5 * 1024 * 1024;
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
  ): Promise<ManageBusinessMenuResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const rows = await this.prisma.businessMenuImage.findMany({
      where: { businessId: business.id },
      orderBy: { sortOrder: 'asc' },
      select: businessMenuImageSelect,
    });
    return ManageBusinessMenuResponseDto.fromPrisma(rows);
  }

  async upload(
    ownerUserId: string,
    businessId: string,
    file: Express.Multer.File,
  ): Promise<ManageBusinessMenuUploadResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    this.assertRequiredImage(file);

    const count = await this.prisma.businessMenuImage.count({
      where: { businessId: business.id },
    });
    if (count >= OWNER_MENU_LIMIT) {
      throw new BadRequestException(
        `Business owner can upload at most ${OWNER_MENU_LIMIT} menu images`,
      );
    }

    const url = await this.s3.uploadPortalBusinessMenu(
      file,
      business.businessId,
    );

    let row: BusinessMenuImageRecord;
    try {
      row = await this.prisma.businessMenuImage.create({
        data: {
          businessId: business.id,
          url,
          sortOrder: count,
        },
        select: businessMenuImageSelect,
      });
    } catch (error) {
      await this.safeDeleteFile(url);
      throw error;
    }

    return ManageBusinessMenuUploadResponseDto.create(row, count + 1);
  }

  async delete(
    ownerUserId: string,
    businessId: string,
    dto: DeleteMenuImagesDto,
  ): Promise<ManageBusinessMenuDeleteResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const uniqueIds = [...new Set(dto.imageIds)];
    const images = await this.prisma.businessMenuImage.findMany({
      where: {
        id: { in: uniqueIds },
        businessId: business.id,
      },
      select: { id: true, url: true },
    });
    if (images.length !== uniqueIds.length) {
      throw new BadRequestException(
        'One or more menu images were not found for this business',
      );
    }

    for (const image of images) {
      await this.safeDeleteFile(image.url);
    }

    const { count: deletedCount } = await this.prisma.businessMenuImage.deleteMany(
      {
        where: {
          id: { in: uniqueIds },
          businessId: business.id,
        },
      },
    );

    const totalCount = await this.prisma.businessMenuImage.count({
      where: { businessId: business.id },
    });
    return ManageBusinessMenuDeleteResponseDto.create(deletedCount, totalCount);
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<{ id: string; businessId: string }> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: { id: true, businessId: true },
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
      throw new BadRequestException('Menu image is required');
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
