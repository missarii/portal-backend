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
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { AskProductQuestionDto } from '../dto/ask-product-question.dto';
import {
  ProductQaCreateResponseDto,
  ProductQaListResponseDto,
} from '../dto/product-question-response.dto';
import { ProductQaQueryDto } from '../dto/product-qa-query.dto';
import { ProductQaService } from '../services/product-qa.service';

/**
 * Buyer-facing product "Questions & Answers".
 * Backs the marketplace product page Q&A widget (list + ask).
 *
 * - GET  /marketplace/products/{productId}/questions  → list Q&A + total count
 * - POST /marketplace/products/{productId}/questions  → ask a question (buyer)
 *
 * `productId` accepts either the internal row id or the public `productId`
 * (e.g. PR0000000001), matching the marketplace product-detail route.
 */
@ApiTags('Product Q&A')
@Controller('marketplace/products/:productId/questions')
export class ProductQaController {
  constructor(private readonly productQaService: ProductQaService) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'List questions & answers for an approved product' })
  @ApiOkResponse({ type: ProductQaListResponseDto })
  list(
    @Param('productId') productId: string,
    @Query() query: ProductQaQueryDto,
  ): Promise<ProductQaListResponseDto> {
    return this.productQaService.list(productId, query.page ?? 1, query.limit ?? 20);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Ask a question about a product' })
  @ApiOkResponse({ type: ProductQaCreateResponseDto })
  ask(
    @Req() req: { user: { id: string } },
    @Param('productId') productId: string,
    @Body() dto: AskProductQuestionDto,
  ): Promise<ProductQaCreateResponseDto> {
    return this.productQaService.ask(req.user.id, productId, dto);
  }
}