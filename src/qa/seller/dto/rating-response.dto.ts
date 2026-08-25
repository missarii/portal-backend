import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';

export class RatingDistributionItemDto {
  @ApiProperty({ example: 5 })
  star: number;
  @ApiProperty({ example: 215 })
  count: number;
  @ApiProperty({ example: 75 })
  percentage: number;
}

export class RatingSummaryDto {
  @ApiProperty({ example: 4.5 })
  avgRating: number;
  @ApiProperty({ example: 1500 })
  totalCount: number;
  @ApiProperty({ type: [RatingDistributionItemDto] })
  distribution: RatingDistributionItemDto[];

  static create(avgRating: number, totalCount: number, distribution: RatingDistributionItemDto[]): RatingSummaryDto {
    const dto = new RatingSummaryDto();
    dto.avgRating = Number(avgRating.toFixed(1));
    dto.totalCount = totalCount;
    dto.distribution = distribution;
    return dto;
  }
}

export class ReviewItemDto {
  @ApiProperty() id: string;
  @ApiProperty() reviewerName: string;
  @ApiProperty() reviewerInitial: string;
  @ApiProperty() rating: number;
  @ApiPropertyOptional({ nullable: true }) title: string | null;
  @ApiPropertyOptional({ nullable: true }) body: string | null;
  @ApiProperty() helpfulCount: number;
  @ApiProperty({ example: true })
  verifiedPurchase: boolean;
  @ApiProperty() createdAt: Date;
}

export class SellerReviewItemDto extends ReviewItemDto {}

export class ProductReviewProductDto {
  @ApiProperty() id: string;
  @ApiProperty() productId: string | null;
  @ApiProperty() title: string;
  @ApiPropertyOptional({ nullable: true }) thumbnail: string | null;
}

export class ProductReviewItemDto extends ReviewItemDto {
  @ApiPropertyOptional({ type: ProductReviewProductDto, nullable: true })
  product: ProductReviewProductDto | null;
}

export class SellerRatingsListResponseDto {
  @ApiProperty({ type: RatingSummaryDto })
  summary: RatingSummaryDto;
  @ApiProperty({ type: [SellerReviewItemDto] })
  reviews: SellerReviewItemDto[];
  @ApiProperty({ type: QaPaginationDto })
  pagination: QaPaginationDto;
}

export class ProductRatingsListResponseDto {
  @ApiProperty({ type: RatingSummaryDto })
  summary: RatingSummaryDto;
  @ApiProperty({ type: [ProductReviewItemDto] })
  reviews: ProductReviewItemDto[];
  @ApiProperty({ type: QaPaginationDto })
  pagination: QaPaginationDto;
}