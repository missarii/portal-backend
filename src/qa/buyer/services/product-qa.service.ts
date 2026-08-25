import { Injectable, NotFoundException } from '@nestjs/common';
import { ProductStatus, ProductQuestionStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';
import {
  mapQuestionItem,
  mapProductHeader,
  QA_QUESTION_SELECT,
} from '../../shared/qa.types';
import { AskProductQuestionDto } from '../dto/ask-product-question.dto';
import {
  ProductQaCreateResponseDto,
  ProductQaItemDto,
  ProductQaListResponseDto,
  ProductQaProductDto,
} from '../dto/product-question-response.dto';

@Injectable()
export class ProductQaService {
  constructor(private readonly prisma: PrismaService) {}

  /** Resolves an approved product by internal id or public productId (slug). */
  private async requireApprovedProduct(identifier: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ productId: identifier }, { id: identifier }],
        status: ProductStatus.APPROVED,
        availability: true,
      },
      select: {
        id: true,
        productId: true,
        title: true,
        images: {
          where: { isPrimary: true },
          take: 1,
          select: {
            mediaFile: { select: { s3Url: true, thumbnailUrl: true } },
          },
        },
      },
    });
    if (!product) {
      throw new NotFoundException(`Product not found: ${identifier}`);
    }
    return product;
  }

  /**
   * GET — returns the product header, the total Questions & Answers count (shown
   * in the widget title, e.g. "Questions & Answers (213)") and the paged list.
   */
  async list(
    identifier: string,
    page: number,
    limit: number,
  ): Promise<ProductQaListResponseDto> {
    const product = await this.requireApprovedProduct(identifier);
    const where = { productId: product.id };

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

    const response = new ProductQaListResponseDto();
    response.product = ProductQaProductDto.fromShape(mapProductHeader(product));
    response.total = total;
    response.questions = rows.map((row) =>
      ProductQaItemDto.fromShape(mapQuestionItem(row)),
    );
    response.pagination = QaPaginationDto.create(page, limit, total);
    return response;
  }

  /** POST — buyer asks a question. Creates a PENDING question for the seller. */
  async ask(
    userId: string,
    identifier: string,
    dto: AskProductQuestionDto,
  ): Promise<ProductQaCreateResponseDto> {
    const product = await this.requireApprovedProduct(identifier);
    const row = await this.prisma.productQuestion.create({
      data: {
        productId: product.id,
        userId,
        body: dto.body.trim(),
        status: ProductQuestionStatus.PENDING,
      },
      select: QA_QUESTION_SELECT,
    });

    const response = new ProductQaCreateResponseDto();
    response.question = ProductQaItemDto.fromShape(mapQuestionItem(row));
    return response;
  }
}