import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ProductReviewItemDto,
  RatingDistributionItemDto,
  SellerReviewItemDto,
} from './rating-response.dto';
import { SellerQuestionItemDto } from './seller-questions-response.dto';

export class TopRatedProductDto {
  @ApiProperty() id: string;
  @ApiProperty() productId: string | null;
  @ApiProperty() title: string;
  @ApiPropertyOptional({ nullable: true }) thumbnail: string | null;
  @ApiProperty({ example: 4.8 })
  avgRating: number;
  @ApiProperty({ example: 1024 })
  reviewCount: number;
}

export class QaDashboardStatsDto {
  @ApiProperty({ example: 4.5 })
  avgSellerRating: number;
  @ApiProperty({ example: 4.2 })
  avgProductRating: number;
  @ApiProperty({ example: 80 })
  responseRate: number;
  @ApiPropertyOptional({ nullable: true })
  avgResponseMinutes: number | null;
  @ApiProperty({ example: 'Within 5 minutes' })
  responseTimeLabel: string;
  @ApiProperty({ example: 18 })
  pendingQuestions: number;
  @ApiProperty({ example: 213 })
  totalQuestions: number;
  @ApiProperty({ example: 195 })
  totalAnswered: number;
  @ApiProperty({ example: 1024 })
  totalStoreReviews: number;
  @ApiProperty({ example: 2314 })
  totalProductReviews: number;
}

export class QaDashboardResponseDto {
  @ApiProperty({ type: QaDashboardStatsDto })
  stats: QaDashboardStatsDto;

  @ApiProperty({ type: [RatingDistributionItemDto] })
  sellerRatingBreakdown: RatingDistributionItemDto[];

  @ApiProperty({ type: [RatingDistributionItemDto] })
  productRatingBreakdown: RatingDistributionItemDto[];

  @ApiProperty({ type: [TopRatedProductDto] })
  topRatedProducts: TopRatedProductDto[];

  @ApiProperty({ type: [SellerReviewItemDto] })
  recentSellerRatings: SellerReviewItemDto[];

  @ApiProperty({ type: [ProductReviewItemDto] })
  recentProductReviews: ProductReviewItemDto[];

  @ApiProperty({ type: [SellerQuestionItemDto] })
  recentQuestions: SellerQuestionItemDto[];
}