import { Injectable } from '@nestjs/common';
import { Prisma, ProductQuestionStatus, ReviewVisibility } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';
import {
  averageResponseMinutes,
  maskUserName,
  minutesToResponseLabel,
  responseTimeLabel,
} from '../../shared/qa-display';
import {
  initialLabel,
  mapProductHeader,
  mapQuestionItem,
  QA_QUESTION_SELECT,
} from '../../shared/qa.types';
import {
  ProductRatingsListResponseDto,
  ProductReviewItemDto,
  ProductReviewProductDto,
  RatingDistributionItemDto,
  RatingSummaryDto,
  SellerRatingsListResponseDto,
  SellerReviewItemDto,
} from '../dto/rating-response.dto';
import {
  QaDashboardResponseDto,
  QaDashboardStatsDto,
  TopRatedProductDto,
} from '../dto/dashboard-response.dto';
import { SellerQuestionItemDto } from '../dto/seller-questions-response.dto';

const MAX_TOP_RATED = 5;
const MAX_RECENT = 3;

@Injectable()
export class SellerQaStatsService {
  constructor(private readonly prisma: PrismaService) {}
  // ─── Shared aggregations ───────────────────────────────────────────────────

  private distribution(rows: Array<{ rating: number; count: number }>): RatingDistributionItemDto[] {
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    const map = new Map<number, number>(rows.map((r) => [r.rating, r.count]));
    const out: RatingDistributionItemDto[] = [];
    for (let star = 5; star >= 1; star -= 1) {
      const count = map.get(star) ?? 0;
      out.push({ star, count, percentage: total ? Math.round((count / total) * 100) : 0 });
    }
    return out;
  }

  private async sellerProductIds(sellerId: string): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: { sellerId },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  private responseRate(answered: number, total: number): number {
    return total ? Math.round((answered / total) * 100) : 0;
  }

  // ─── DASHBOARD ─────────────────────────────────────────────────────────────

  async dashboard(sellerId: string): Promise<QaDashboardResponseDto> {
    const productIds = await this.sellerProductIds(sellerId);

    const [
      storeRatingAgg,
      storeRatingRows,
      productReviewAgg,
      productReviewRows,
      pendingCount,
      answeredCount,
      answerTimes,
      topRatedRows,
    ] = await Promise.all([
      this.prisma.storeRating.aggregate({
        where: { sellerId, status: ReviewVisibility.PUBLISHED },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      this.prisma.storeRating.groupBy({
        by: ['rating'],
        where: { sellerId, status: ReviewVisibility.PUBLISHED },
        _count: { rating: true },
      }),
      this.prisma.productReview.aggregate({
        where: { productId: { in: productIds }, status: ReviewVisibility.PUBLISHED },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      this.prisma.productReview.groupBy({
        by: ['rating'],
        where: { productId: { in: productIds }, status: ReviewVisibility.PUBLISHED },
        _count: { rating: true },
      }),
      this.prisma.productQuestion.count({
        where: { product: { sellerId }, status: ProductQuestionStatus.PENDING },
      }),
      this.prisma.productQuestion.count({
        where: { product: { sellerId }, status: ProductQuestionStatus.ANSWERED },
      }),
      this.prisma.productQuestion.findMany({
        where: { product: { sellerId }, answer: { isNot: null } },
        select: { createdAt: true, answer: { select: { createdAt: true } } },
      }),
      this.prisma.productReview.groupBy({
        by: ['productId'],
        where: { productId: { in: productIds }, status: ReviewVisibility.PUBLISHED },
        _avg: { rating: true },
        _count: { rating: true },
        orderBy: { _avg: { rating: 'desc' } },
        take: MAX_TOP_RATED,
      }),
    ]);

    const totalQuestions = pendingCount + answeredCount;
    const avgMinutes = averageResponseMinutes(
      answerTimes.map((a) => ({ askedAt: a.createdAt, answeredAt: a.answer!.createdAt })),
    );
    const stats = new QaDashboardStatsDto();
    stats.avgSellerRating = Number((storeRatingAgg._avg.rating ?? 0).toFixed(1));
    stats.avgProductRating = Number((productReviewAgg._avg.rating ?? 0).toFixed(1));
    stats.responseRate = this.responseRate(answeredCount, totalQuestions);
    stats.avgResponseMinutes = avgMinutes;
    stats.responseTimeLabel = avgMinutes === null ? 'Not available' : minutesToResponseLabel(avgMinutes);
    stats.pendingQuestions = pendingCount;
    stats.totalQuestions = totalQuestions;
    stats.totalAnswered = answeredCount;
    stats.totalStoreReviews = storeRatingAgg._count.rating ?? 0;
    stats.totalProductReviews = productReviewAgg._count.rating ?? 0;

    const topProducts = await this.prisma.product.findMany({
      where: { id: { in: topRatedRows.map((r) => r.productId) } },
      select: {
        id: true,
        productId: true,
        title: true,
        images: {
          where: { isPrimary: true },
          take: 1,
          select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
        },
      },
    });
    const topProductsById = new Map(topProducts.map((p) => [p.id, p]));

    const dashboard = new QaDashboardResponseDto();
    dashboard.stats = stats;
    dashboard.sellerRatingBreakdown = this.distribution(
      storeRatingRows.map((r) => ({ rating: r.rating, count: r._count.rating })),
    );
    dashboard.productRatingBreakdown = this.distribution(
      productReviewRows.map((r) => ({ rating: r.rating, count: r._count.rating })),
    );
    dashboard.topRatedProducts = topRatedRows.map((row) => {
      const product = topProductsById.get(row.productId);
      const dto = new TopRatedProductDto();
      dto.id = row.productId;
      dto.productId = product?.productId ?? null;
      dto.title = product?.title ?? '';
      dto.thumbnail =
        product?.images?.[0]?.mediaFile?.s3Url || product?.images?.[0]?.mediaFile?.thumbnailUrl || null;
      dto.avgRating = Number((row._avg.rating ?? 0).toFixed(1));
      dto.reviewCount = row._count.rating;
      return dto;
    });
    const [recentSellerRatings, recentProductReviews, recentQuestions] = await Promise.all([
      this.prisma.storeRating.findMany({
        where: { sellerId, status: ReviewVisibility.PUBLISHED },
        orderBy: { createdAt: 'desc' },
        take: MAX_RECENT,
        select: this.storeRatingItemSelect(),
      }),
      this.prisma.productReview.findMany({
        where: { productId: { in: productIds }, status: ReviewVisibility.PUBLISHED },
        orderBy: { createdAt: 'desc' },
        take: MAX_RECENT,
        select: this.productReviewItemSelect(),
      }),
      this.prisma.productQuestion.findMany({
        where: { product: { sellerId } },
        orderBy: { createdAt: 'desc' },
        take: MAX_RECENT,
        select: QA_QUESTION_SELECT,
      }),
    ]);
    dashboard.recentSellerRatings = recentSellerRatings.map((r) => this.mapStoreRating(r));
    dashboard.recentProductReviews = recentProductReviews.map((r) => this.mapProductReview(r));
    dashboard.recentQuestions = recentQuestions.map((row) =>
      SellerQuestionItemDto.fromShape(mapQuestionItem(row), mapProductHeader(row.product)),
    );
    return dashboard;
  }
  // ─── SELECTS ───────────────────────────────────────────────────────────────

  private storeRatingItemSelect() {
    return {
      id: true,
      rating: true,
      body: true,
      helpfulCount: true,
      status: true,
      createdAt: true,
      user: { select: { fullName: true, profilePictureUrl: true } },
    } satisfies Prisma.StoreRatingSelect;
  }

  private productReviewItemSelect() {
    return {
      id: true,
      rating: true,
      title: true,
      body: true,
      helpfulCount: true,
      status: true,
      createdAt: true,
      user: { select: { fullName: true, profilePictureUrl: true } },
      product: {
        select: {
          id: true,
          productId: true,
          title: true,
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { mediaFile: { select: { s3Url: true, thumbnailUrl: true } } },
          },
        },
      },
    } satisfies Prisma.ProductReviewSelect;
  }

  private mapStoreRating(row: any): SellerReviewItemDto {
    const dto = new SellerReviewItemDto();
    dto.id = row.id;
    dto.reviewerName = maskUserName(row.user?.fullName);
    dto.reviewerInitial = initialLabel(row.user?.fullName);
    dto.rating = row.rating;
    dto.title = row.title ?? null;
    dto.body = row.body ?? null;
    dto.helpfulCount = row.helpfulCount;
    dto.verifiedPurchase = row.verifiedPurchase ?? false;
    dto.createdAt = row.createdAt;
    return dto;
  }

  private mapProductReview(row: any): ProductReviewItemDto {
    const dto = new ProductReviewItemDto();
    dto.id = row.id;
    dto.reviewerName = maskUserName(row.user?.fullName);
    dto.reviewerInitial = initialLabel(row.user?.fullName);
    dto.rating = row.rating;
    dto.title = row.title ?? null;
    dto.body = row.body ?? null;
    dto.helpfulCount = row.helpfulCount;
    dto.verifiedPurchase = row.verifiedPurchase ?? false;
    dto.createdAt = row.createdAt;
    if (row.product) {
      const prod = mapProductHeader(row.product as any);
      const p = new ProductReviewProductDto();
      p.id = prod.id;
      p.productId = prod.productId;
      p.title = prod.title;
      p.thumbnail = prod.thumbnail;
      dto.product = p;
    } else {
      dto.product = null;
    }
    return dto;
  }

  // ─── SELLER RATINGS LIST ───────────────────────────────────────────────────

  async sellerRatings(sellerId: string, page: number, limit: number): Promise<SellerRatingsListResponseDto> {
    const where = { sellerId, status: ReviewVisibility.PUBLISHED };
    const [total, rows] = await Promise.all([
      this.prisma.storeRating.count({ where }),
      this.prisma.storeRating.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: this.storeRatingItemSelect(),
      }),
    ]);

    const dto = new SellerRatingsListResponseDto();
    dto.summary = await this.sellerRatingSummary(sellerId);
    dto.reviews = rows.map((r) => this.mapStoreRating(r));
    dto.pagination = QaPaginationDto.create(page, limit, total);
    return dto;
  }

  private async sellerRatingSummary(sellerId: string): Promise<RatingSummaryDto> {
    const [agg, groupRows] = await Promise.all([
      this.prisma.storeRating.aggregate({
        where: { sellerId, status: ReviewVisibility.PUBLISHED },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      this.prisma.storeRating.groupBy({
        by: ['rating'],
        where: { sellerId, status: ReviewVisibility.PUBLISHED },
        _count: { rating: true },
      }),
    ]);
    return RatingSummaryDto.create(
      agg._avg.rating ?? 0,
      agg._count.rating ?? 0,
      this.distribution(groupRows.map((r) => ({ rating: r.rating, count: r._count.rating }))),
    );
  }

  // ─── PRODUCT RATINGS LIST ──────────────────────────────────────────────────

  async productRatings(
    sellerId: string,
    productIdentifier: string | undefined,
    page: number,
    limit: number,
  ): Promise<ProductRatingsListResponseDto> {
    let productWhere: Prisma.ProductReviewWhereInput = { product: { sellerId } };
    if (productIdentifier) {
      const product = await this.prisma.product.findFirst({
        where: { OR: [{ productId: productIdentifier }, { id: productIdentifier }], sellerId },
        select: { id: true },
      });
      if (product) productWhere = { productId: product.id };
      else productWhere = { productId: '__none__' };
    }
    const where: Prisma.ProductReviewWhereInput = {
      ...productWhere,
      status: ReviewVisibility.PUBLISHED,
    };

    const [total, rows] = await Promise.all([
      this.prisma.productReview.count({ where }),
      this.prisma.productReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: this.productReviewItemSelect(),
      }),
    ]);

    const dto = new ProductRatingsListResponseDto();
    dto.summary = await this.productRatingSummary(productWhere);
    dto.reviews = rows.map((r) => this.mapProductReview(r));
    dto.pagination = QaPaginationDto.create(page, limit, total);
    return dto;
  }

  private async productRatingSummary(where: Prisma.ProductReviewWhereInput): Promise<RatingSummaryDto> {
    const active = { ...where, status: ReviewVisibility.PUBLISHED };
    const [agg, groupRows] = await Promise.all([
      this.prisma.productReview.aggregate({ where: active, _avg: { rating: true }, _count: { rating: true } }),
      this.prisma.productReview.groupBy({
        by: ['rating'],
        where: active,
        _count: { rating: true },
      }),
    ]);
    return RatingSummaryDto.create(
            agg._avg.rating ?? 0,
      agg._count.rating ?? 0,
      this.distribution(groupRows.map((r) => ({ rating: r.rating, count: r._count.rating }))),
    );
  }
}