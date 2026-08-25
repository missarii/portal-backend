import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AnswerResponderKind, ProductQuestionStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';
import {
  mapProductHeader,
  mapQuestionItem,
  QA_QUESTION_SELECT,
} from '../../shared/qa.types';
import { AnswerProductQuestionDto } from '../dto/answer-product-question.dto';
import {
  SellerQuestionEnvelopeDto,
  SellerQuestionItemDto,
  SellerQuestionsListResponseDto,
} from '../dto/seller-questions-response.dto';

@Injectable()
export class SellerQaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Optional product filter (internal id or public productId) scoped to the
   * seller's catalogue — returns null when no product filter is requested.
   */
  private async resolveSellerProductId(
    sellerId: string,
    productIdentifier?: string,
  ): Promise<string | null> {
    if (!productIdentifier) return null;
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ productId: productIdentifier }, { id: productIdentifier }],
        sellerId,
      },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found for this seller');
    return product.id;
  }

  private async buildList(
    sellerId: string,
    resolvedProductId: string | null,
    statusFilter: string | undefined,
    page: number,
    limit: number,
  ) {
    const where: any = { product: { sellerId } };
    if (resolvedProductId) where.productId = resolvedProductId;
    if (statusFilter && statusFilter !== 'ALL') {
      where.status = statusFilter as ProductQuestionStatus;
    }

    const [total, rows] = await Promise.all([
      this.prisma.productQuestion.count({ where }),
      this.prisma.productQuestion.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: QA_QUESTION_SELECT,
      }),
    ]);

    const dto = new SellerQuestionsListResponseDto();
    dto.questions = rows.map((row) =>
      SellerQuestionItemDto.fromShape(mapQuestionItem(row), mapProductHeader(row.product)),
    );
    dto.pagination = QaPaginationDto.create(page, limit, total);
    return dto;
  }

  /** GET /partners/ecommerce/qa/questions — full Q&A list with optional filters. */
  async listQuestions(
    sellerId: string,
    productIdentifier: string | undefined,
    status: string | undefined,
    page: number,
    limit: number,
  ): Promise<SellerQuestionsListResponseDto> {
    const resolvedProductId = await this.resolveSellerProductId(sellerId, productIdentifier);
    return this.buildList(sellerId, resolvedProductId, status, page, limit);
  }

  /** GET /partners/ecommerce/qa/questions/pending — only PENDING questions. */
  async pendingQuestions(
    sellerId: string,
    page: number,
    limit: number,
  ): Promise<SellerQuestionsListResponseDto> {
    return this.buildList(sellerId, null, ProductQuestionStatus.PENDING, page, limit);
  }

  /** POST /partners/ecommerce/qa/questions/:questionId/answer */
  async answer(
    sellerId: string,
    questionId: string,
    dto: AnswerProductQuestionDto,
  ): Promise<SellerQuestionEnvelopeDto> {
    const question = await this.prisma.productQuestion.findFirst({
      where: {
        id: questionId,
        product: { sellerId },
      },
      select: {
        id: true,
        productId: true,
        answer: { select: { id: true } },
        product: {
          select: {
            id: true,
            productId: true,
            title: true,
            sellerId: true,
          },
        },
      },
    });
    if (!question) {
      throw new NotFoundException('Question not found for this seller');
    }
    if (question.answer) {
      throw new ConflictException('This question already has an answer');
    }

    await this.prisma.$transaction([
      this.prisma.productAnswer.create({
        data: {
          productId: question.productId,
          questionId: question.id,
          sellerId,
          body: dto.body.trim(),
          responderKind: AnswerResponderKind.SELLER,
        },
      }),
      this.prisma.productQuestion.update({
        where: { id: question.id },
        data: { status: ProductQuestionStatus.ANSWERED },
      }),
    ]);

    const row = await this.prisma.productQuestion.findUniqueOrThrow({
      where: { id: question.id },
      select: QA_QUESTION_SELECT,
    });

    const envelope = new SellerQuestionEnvelopeDto();
    envelope.question = SellerQuestionItemDto.fromShape(
      mapQuestionItem(row),
      mapProductHeader(row.product),
    );
    return envelope;
  }
}