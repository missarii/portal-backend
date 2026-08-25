import { ApiProperty } from '@nestjs/swagger';

/**
 * Standard pagination envelope shared by the buyer Q&A widget and the seller
 * "Questions & Answers" / "Ratings & Reviews" lists. Mirrors the Portal Business
 * ProfilePaginationDto.
 */
export class QaPaginationDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  limit: number;

  @ApiProperty({ example: 213 })
  total: number;

  @ApiProperty({ example: 11 })
  totalPages: number;

  @ApiProperty({ example: true })
  hasNext: boolean;

  @ApiProperty({ example: false })
  hasPrev: boolean;

  static create(page: number, limit: number, total: number): QaPaginationDto {
    const dto = new QaPaginationDto();
    dto.page = page;
    dto.limit = limit;
    dto.total = total;
    dto.totalPages = Math.ceil(total / limit) || 1;
    dto.hasNext = page < dto.totalPages;
    dto.hasPrev = page > 1;
    return dto;
  }
}