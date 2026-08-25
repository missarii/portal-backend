import { ApiProperty } from '@nestjs/swagger';
import { BusinessCategoryItemDto } from '../../categories/dto/business-category-response.dto';
import { ExplorePaginationDto } from './explore-pagination.dto';

export class ExploreTrendingCategoriesResponseDto {
  @ApiProperty({ type: [BusinessCategoryItemDto] })
  categories: BusinessCategoryItemDto[];

  @ApiProperty({ type: ExplorePaginationDto })
  pagination: ExplorePaginationDto;

  static create(
    categories: BusinessCategoryItemDto[],
    page: number,
    limit: number,
    total: number,
  ): ExploreTrendingCategoriesResponseDto {
    const dto = new ExploreTrendingCategoriesResponseDto();
    dto.categories = categories;
    dto.pagination = ExplorePaginationDto.create(page, limit, total);
    return dto;
  }
}
