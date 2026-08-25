import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';
import { QaProductHeaderShape, QaQuestionItemShape } from '../../shared/qa.types';

export class SellerQuestionProductDto {
  @ApiProperty() id: string;
  @ApiProperty() productId: string | null;
  @ApiProperty() title: string;
  @ApiPropertyOptional({ nullable: true }) thumbnail: string | null;

  static fromShape(shape: QaProductHeaderShape): SellerQuestionProductDto {
    const dto = new SellerQuestionProductDto();
    dto.id = shape.id;
    dto.productId = shape.productId;
    dto.title = shape.title;
    dto.thumbnail = shape.thumbnail;
    return dto;
  }
}

export class QuestionAnswerDto {
  @ApiProperty() body: string;
  @ApiProperty() responderLabel: string;
  @ApiProperty() answeredAt: Date;
  @ApiProperty() responseTimeLabel: string;
}

export class SellerQuestionItemDto {
  @ApiProperty() id: string;
  @ApiProperty() body: string;
  @ApiProperty() askerDisplayName: string;
  @ApiProperty() askedAt: Date;
  @ApiProperty({ enum: ['PENDING', 'ANSWERED'] })
  status: string;
  @ApiProperty({ example: true })
  pending: boolean;
  @ApiProperty({ type: SellerQuestionProductDto })
  product: SellerQuestionProductDto;
  @ApiPropertyOptional({ type: QuestionAnswerDto, nullable: true })
  answer: QuestionAnswerDto | null;

  static fromShape(shape: QaQuestionItemShape, product: QaProductHeaderShape): SellerQuestionItemDto {
    const dto = new SellerQuestionItemDto();
    dto.id = shape.id;
    dto.body = shape.body;
    dto.askerDisplayName = shape.askerDisplayName;
    dto.askedAt = shape.askedAt;
    dto.status = shape.status;
    dto.pending = shape.status === 'PENDING';
    dto.product = SellerQuestionProductDto.fromShape(product);
    dto.answer = shape.answer
      ? {
          body: shape.answer.body,
          responderLabel: shape.answer.responderLabel,
          answeredAt: shape.answer.answeredAt,
          responseTimeLabel: shape.answer.responseTimeLabel,
        }
      : null;
    return dto;
  }
}

export class SellerQuestionsListResponseDto {
  @ApiProperty({ type: [SellerQuestionItemDto] })
  questions: SellerQuestionItemDto[];

  @ApiProperty({ type: QaPaginationDto })
  pagination: QaPaginationDto;
}

export class SellerQuestionEnvelopeDto {
  @ApiProperty({ type: SellerQuestionItemDto })
  question: SellerQuestionItemDto;
}