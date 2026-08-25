import { ApiProperty } from '@nestjs/swagger';

export class ProfilePaginationDto {
  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  total: number;

  @ApiProperty()
  totalPages: number;

  @ApiProperty()
  hasNext: boolean;

  @ApiProperty()
  hasPrev: boolean;

  static create(
    page: number,
    limit: number,
    total: number,
  ): ProfilePaginationDto {
    const dto = new ProfilePaginationDto();
    dto.page = page;
    dto.limit = limit;
    dto.total = total;
    dto.totalPages = Math.ceil(total / limit) || 1;
    dto.hasNext = page < dto.totalPages;
    dto.hasPrev = page > 1;
    return dto;
  }
}
