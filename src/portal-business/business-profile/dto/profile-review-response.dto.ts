import { ApiProperty } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { maskDisplayName } from '../display-name';
import { ProfilePaginationDto } from './profile-pagination.dto';

export const REVIEW_PREVIEW_LIMIT = 3;

export const profileReviewSelect = {
  id: true,
  rating: true,
  body: true,
  helpfulCount: true,
  createdAt: true,
  user: {
    select: {
      fullName: true,
      profilePictureUrl: true,
    },
  },
  media: {
    orderBy: { sortOrder: 'asc' as const },
    select: { url: true },
  },
} satisfies Prisma.BusinessReviewSelect;

export type ProfileReviewRecord = Prisma.BusinessReviewGetPayload<{
  select: typeof profileReviewSelect;
}>;

export class ProfileReviewItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty({ nullable: true })
  profilePictureUrl: string | null;

  @ApiProperty()
  rating: number;

  @ApiProperty()
  body: string;

  @ApiProperty({ type: [String] })
  mediaUrls: string[];

  @ApiProperty()
  helpfulCount: number;

  @ApiProperty()
  viewerMarkedHelpful: boolean;

  @ApiProperty()
  createdAt: Date;

  static fromPrisma(
    row: ProfileReviewRecord,
    viewerMarkedHelpful: boolean,
  ): ProfileReviewItemDto {
    const dto = new ProfileReviewItemDto();
    dto.id = row.id;
    dto.displayName = maskDisplayName(row.user.fullName);
    dto.profilePictureUrl = row.user.profilePictureUrl;
    dto.rating = row.rating;
    dto.body = row.body;
    dto.mediaUrls = row.media.map((item) => item.url);
    dto.helpfulCount = row.helpfulCount;
    dto.viewerMarkedHelpful = viewerMarkedHelpful;
    dto.createdAt = row.createdAt;
    return dto;
  }
}

export class ProfileReviewsPreviewDto {
  @ApiProperty()
  totalCount: number;

  @ApiProperty({ type: [ProfileReviewItemDto] })
  items: ProfileReviewItemDto[];
}

export class ProfileReviewsListResponseDto {
  @ApiProperty({ type: [ProfileReviewItemDto] })
  reviews: ProfileReviewItemDto[];

  @ApiProperty({ type: ProfilePaginationDto })
  pagination: ProfilePaginationDto;

  static create(
    reviews: ProfileReviewItemDto[],
    page: number,
    limit: number,
    total: number,
  ): ProfileReviewsListResponseDto {
    const dto = new ProfileReviewsListResponseDto();
    dto.reviews = reviews;
    dto.pagination = ProfilePaginationDto.create(page, limit, total);
    return dto;
  }
}

export class ProfileReviewEnvelopeDto {
  @ApiProperty({ type: ProfileReviewItemDto })
  review: ProfileReviewItemDto;

  static create(review: ProfileReviewItemDto): ProfileReviewEnvelopeDto {
    const dto = new ProfileReviewEnvelopeDto();
    dto.review = review;
    return dto;
  }
}
