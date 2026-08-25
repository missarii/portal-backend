import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BusinessReviewStatus, Prisma } from '@prisma/client';
import { S3Service } from '../../../common/services/s3.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateBusinessReviewDto } from '../dto/create-business-review.dto';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import {
  ProfileReviewEnvelopeDto,
  ProfileReviewItemDto,
  ProfileReviewsListResponseDto,
  profileReviewSelect,
} from '../dto/profile-review-response.dto';
import { BusinessProfileListingService } from './business-profile-listing.service';

@Injectable()
export class BusinessProfileReviewsService {
  private readonly logger = new Logger(BusinessProfileReviewsService.name);
  private readonly maxBytes = 5 * 1024 * 1024;
  private readonly maxFiles = 3;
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
    query: ProfilePageQueryDto,
    viewerUserId?: string | null,
  ): Promise<ProfileReviewsListResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = {
      businessId: business.id,
      status: BusinessReviewStatus.PUBLISHED,
    };

    const [total, rows] = await Promise.all([
      this.prisma.businessReview.count({ where }),
      this.prisma.businessReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: profileReviewSelect,
      }),
    ]);

    const helpfulIds = await this.loadViewerHelpfulIds(
      viewerUserId,
      rows.map((row) => row.id),
    );

    return ProfileReviewsListResponseDto.create(
      rows.map((row) =>
        ProfileReviewItemDto.fromPrisma(row, helpfulIds.has(row.id)),
      ),
      page,
      limit,
      total,
    );
  }

  async create(
    userId: string,
    businessId: string,
    dto: CreateBusinessReviewDto,
    files: Express.Multer.File[] = [],
  ): Promise<ProfileReviewEnvelopeDto> {
    const business = await this.listing.requireApproved(businessId);
    this.assertImages(files);

    const existing = await this.prisma.businessReview.findUnique({
      where: {
        businessId_userId: { businessId: business.id, userId },
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this business');
    }

    const uploadedUrls: string[] = [];
    try {
      for (const file of files) {
        uploadedUrls.push(
          await this.s3.uploadPortalBusinessReviewMedia(
            file,
            business.businessId,
          ),
        );
      }

      const review = await this.prisma.$transaction(async (tx) => {
        const created = await tx.businessReview.create({
          data: {
            businessId: business.id,
            userId,
            rating: dto.rating,
            body: dto.body.trim(),
            status: BusinessReviewStatus.PUBLISHED,
            media: {
              create: uploadedUrls.map((url, index) => ({
                url,
                sortOrder: index,
              })),
            },
          },
          select: profileReviewSelect,
        });
        await this.recomputeAggregates(tx, business.id);
        return created;
      });

      return ProfileReviewEnvelopeDto.create(
        ProfileReviewItemDto.fromPrisma(review, false),
      );
    } catch (error) {
      await Promise.all(uploadedUrls.map((url) => this.safeDeleteFile(url)));
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already reviewed this business');
      }
      throw error;
    }
  }

  async toggleHelpful(
    userId: string,
    businessId: string,
    reviewId: string,
  ): Promise<ProfileReviewEnvelopeDto> {
    const business = await this.listing.requireApproved(businessId);
    const review = await this.prisma.businessReview.findFirst({
      where: {
        id: reviewId,
        businessId: business.id,
        status: BusinessReviewStatus.PUBLISHED,
      },
      select: { id: true },
    });
    if (!review) {
      throw new NotFoundException('Review not found');
    }

    const existing = await this.prisma.businessReviewHelpful.findUnique({
      where: { reviewId_userId: { reviewId, userId } },
      select: { reviewId: true },
    });

    await this.prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.businessReviewHelpful.delete({
          where: { reviewId_userId: { reviewId, userId } },
        });
        await tx.businessReview.update({
          where: { id: reviewId },
          data: { helpfulCount: { decrement: 1 } },
        });
      } else {
        await tx.businessReviewHelpful.create({
          data: { reviewId, userId },
        });
        await tx.businessReview.update({
          where: { id: reviewId },
          data: { helpfulCount: { increment: 1 } },
        });
      }
    });

    const updated = await this.prisma.businessReview.findUniqueOrThrow({
      where: { id: reviewId },
      select: profileReviewSelect,
    });
    return ProfileReviewEnvelopeDto.create(
      ProfileReviewItemDto.fromPrisma(updated, !existing),
    );
  }

  async loadViewerHelpfulIds(
    userId: string | null | undefined,
    reviewIds: string[],
  ): Promise<Set<string>> {
    if (!userId || reviewIds.length === 0) {
      return new Set();
    }
    const rows = await this.prisma.businessReviewHelpful.findMany({
      where: { userId, reviewId: { in: reviewIds } },
      select: { reviewId: true },
    });
    return new Set(rows.map((row) => row.reviewId));
  }

  private async recomputeAggregates(
    tx: Prisma.TransactionClient,
    internalId: string,
  ): Promise<void> {
    const aggregate = await tx.businessReview.aggregate({
      where: {
        businessId: internalId,
        status: BusinessReviewStatus.PUBLISHED,
      },
      _avg: { rating: true },
      _count: { _all: true },
    });
    await tx.business.update({
      where: { id: internalId },
      data: {
        avgRating: aggregate._avg.rating ?? 0,
        reviewCount: aggregate._count._all,
      },
    });
  }

  private assertImages(files: Express.Multer.File[]): void {
    if (files.length > this.maxFiles) {
      throw new BadRequestException(
        `You can attach at most ${this.maxFiles} photos`,
      );
    }
    for (const file of files) {
      if (file.size > this.maxBytes) {
        throw new BadRequestException('Each photo must be under 5MB');
      }
      if (!this.allowedImageMimeTypes.has(file.mimetype)) {
        throw new BadRequestException(
          'Invalid file type. Only JPEG, PNG, and WEBP images are allowed',
        );
      }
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
