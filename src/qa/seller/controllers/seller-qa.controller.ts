import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { SellerJwtAuthGuard } from '../../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { AnswerProductQuestionDto } from '../dto/answer-product-question.dto';
import { SellerQaQueryDto } from '../dto/seller-qa-query.dto';
import { SellerQuestionsListResponseDto, SellerQuestionEnvelopeDto } from '../dto/seller-questions-response.dto';
import { QaDashboardResponseDto } from '../dto/dashboard-response.dto';
import { ProductRatingsListResponseDto, SellerRatingsListResponseDto } from '../dto/rating-response.dto';
import { SellerQaService } from '../services/seller-qa.service';
import { SellerQaStatsService } from '../services/seller-qa-stats.service';

/**
 * Seller "Ratings, Reviews & Questions" hub (+ the Q&A management panel).
 *
 * - GET  /partners/ecommerce/qa/dashboard              → hub KPIs + top products
 * - GET  /partners/ecommerce/qa/questions              → all Q&A (filters)
 * - GET  /partners/ecommerce/qa/questions/pending       → pending questions only
 * - POST /partners/ecommerce/qa/questions/:id/answer    → answer a question
 * - GET  /partners/ecommerce/qa/seller-ratings          → store reviews list
 * - GET  /partners/ecommerce/qa/product-ratings         → product reviews list
 *
 * All routes require a seller JWT (SellerJwtAuthGuard). `req.user.id` is the
 * seller account id.
 */
@ApiTags('Seller — Ratings, Reviews & Questions')
@ApiBearerAuth()
@UseGuards(SellerJwtAuthGuard)
@Controller('partners/ecommerce/qa')
export class SellerQaController {
  constructor(
    private readonly qaService: SellerQaService,
    private readonly statsService: SellerQaStatsService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Seller Ratings, Reviews & Questions dashboard' })
  @ApiOkResponse({ type: QaDashboardResponseDto })
  dashboard(@Req() req: { user: { id: string } }): Promise<QaDashboardResponseDto> {
    return this.statsService.dashboard(req.user.id);
  }

  @Get('questions')
  @ApiOperation({ summary: 'List product Questions & Answers (filterable)' })
  @ApiOkResponse({ type: SellerQuestionsListResponseDto })
  listQuestions(
    @Req() req: { user: { id: string } },
    @Query() query: SellerQaQueryDto,
  ): Promise<SellerQuestionsListResponseDto> {
    return this.qaService.listQuestions(
      req.user.id,
      query.productId,
      query.status,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Get('questions/pending')
  @ApiOperation({ summary: 'List pending (unanswered) questions' })
  @ApiOkResponse({ type: SellerQuestionsListResponseDto })
  pendingQuestions(
    @Req() req: { user: { id: string } },
    @Query() query: SellerQaQueryDto,
  ): Promise<SellerQuestionsListResponseDto> {
    return this.qaService.pendingQuestions(req.user.id, query.page ?? 1, query.limit ?? 20);
  }

  @Post('questions/:questionId/answer')
  @ApiOperation({ summary: 'Answer a buyer question' })
  @ApiOkResponse({ type: SellerQuestionEnvelopeDto })
  answerQuestion(
    @Req() req: { user: { id: string } },
    @Param('questionId') questionId: string,
    @Body() dto: AnswerProductQuestionDto,
  ): Promise<SellerQuestionEnvelopeDto> {
    return this.qaService.answer(req.user.id, questionId, dto);
  }

  @Get('seller-ratings')
  @ApiOperation({ summary: 'Seller (store) ratings & reviews list' })
  @ApiOkResponse({ type: SellerRatingsListResponseDto })
  sellerRatings(
    @Req() req: { user: { id: string } },
    @Query() query: SellerQaQueryDto,
  ): Promise<SellerRatingsListResponseDto> {
    return this.statsService.sellerRatings(req.user.id, query.page ?? 1, query.limit ?? 20);
  }

  @Get('product-ratings')
  @ApiOperation({ summary: 'Product ratings & reviews list (optional product filter)' })
  @ApiOkResponse({ type: ProductRatingsListResponseDto })
  productRatings(
    @Req() req: { user: { id: string } },
    @Query() query: SellerQaQueryDto,
  ): Promise<ProductRatingsListResponseDto> {
    return this.statsService.productRatings(
      req.user.id,
      query.productId,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }
}