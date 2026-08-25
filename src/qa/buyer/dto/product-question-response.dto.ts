import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QaPaginationDto } from '../../shared/qa-pagination.dto';
import {
  QaProductHeaderShape,
  QaQuestionItemShape,
  mapProductHeader as sharedMapProductHeader,
  mapQuestionItem as sharedMapQuestionItem,
} from '../../shared/qa.types';

export class ProductQaProductDto {
  @ApiProperty() id: string;
  @ApiProperty() productId: string | null;
  @ApiProperty() title: string;
  @ApiPropertyOptional({ nullable: true }) thumbnail: string | null;

  static fromShape(shape: QaProductHeaderShape): ProductQaProductDto {
    const dto = new ProductQaProductDto();
    dto.id = shape.id;
    dto.productId = shape.productId;
    dto.title = shape.title;
    dto.thumbnail = shape.thumbnail;
    return dto;
  }
}

export class ProductQaAnswerDto {
  @ApiProperty() body: string;
  @ApiProperty() responderLabel: string;
  @ApiProperty() answeredAt: Date;
  @ApiProperty() responseTimeLabel: string;
}

export class ProductQaItemDto {
  @ApiProperty() id: string;
  @ApiProperty() body: string;
  @ApiProperty() askerDisplayName: string;
  @ApiProperty() askedAt: Date;
  @ApiProperty() status: string;
  @ApiPropertyOptional({ type: ProductQaAnswerDto, nullable: true })
  answer: ProductQaAnswerDto | null;

  static fromShape(shape: QaQuestionItemShape): ProductQaItemDto {
    const dto = new ProductQaItemDto();
    dto.id = shape.id;
    dto.body = shape.body;
    dto.askerDisplayName = shape.askerDisplayName;
    dto.askedAt = shape.askedAt;
    dto.status = shape.status;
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

export class ProductQaListResponseDto {
  @ApiProperty({ type: ProductQaProductDto })
  product: ProductQaProductDto;

  @ApiProperty({ example: 213 })
  total: number;

  @ApiProperty({ type: [ProductQaItemDto] })
  questions: ProductQaItemDto[];

  @ApiProperty({ type: QaPaginationDto })
  pagination: QaPaginationDto;
}

export class ProductQaCreateResponseDto {
  @ApiProperty({ type: ProductQaItemDto })
  question: ProductQaItemDto;
}

export { sharedMapProductHeader as mapProductHeader, sharedMapQuestionItem as mapQuestionItem };