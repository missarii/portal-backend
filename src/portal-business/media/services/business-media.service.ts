import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { BusinessMediaUploadResponseDto } from '../dto/business-media-response.dto';
import { BusinessMediaKind } from '../dto/upload-business-media.dto';

@Injectable()
export class BusinessMediaService {
  private readonly logger = new Logger(BusinessMediaService.name);
  private readonly maxBytes = 5 * 1024 * 1024; // 5MB

  constructor(
    private readonly s3: S3Service,
    private readonly prisma: PrismaService,
  ) {}

  async upload(
    file: Express.Multer.File,
    ownerUserId: string,
    businessId: string,
    kind: BusinessMediaKind,
  ): Promise<BusinessMediaUploadResponseDto> {
    if (!file) {
      throw new BadRequestException('No file provided');
    }
    if (file.size > this.maxBytes) {
      throw new BadRequestException('File size must be under 5MB');
    }

    const business = await this.prisma.business.findFirst({
      where: { businessId, ownerUserId },
      select: {
        id: true,
        businessId: true,
        profileImageUrl: true,
        coverImageUrl: true,
      },
    });
    if (!business) {
      throw new NotFoundException('No Portal Business listing for this user');
    }

    const previousUrl =
      kind === BusinessMediaKind.COVER
        ? business.coverImageUrl
        : business.profileImageUrl;

    const url =
      kind === BusinessMediaKind.COVER
        ? await this.s3.uploadPortalBusinessCover(file, business.businessId)
        : await this.s3.uploadPortalBusinessProfile(file, business.businessId);

    try {
      await this.prisma.business.update({
        where: { id: business.id },
        data:
          kind === BusinessMediaKind.COVER
            ? { coverImageUrl: url }
            : { profileImageUrl: url },
      });
    } catch (error) {
      await this.safeDeleteFile(url);
      throw error;
    }

    if (previousUrl && previousUrl !== url) {
      await this.safeDeleteFile(previousUrl);
    }

    return BusinessMediaUploadResponseDto.create(url, kind);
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
