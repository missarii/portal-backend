import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessCategoriesListResponseDto } from '../dto/business-category-response.dto';
import { ListBusinessCategoriesDto } from '../dto/list-business-categories.dto';
import { BusinessCategoriesService } from '../services/business-categories.service';

@ApiTags('Portal Business — Categories')
@Controller('portal-business/categories')
export class BusinessCategoriesController {
  constructor(private readonly categoriesService: BusinessCategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List Portal Business categories (L1/L2/L3 tree)' })
  @ApiOkResponse({ type: BusinessCategoriesListResponseDto })
  list(
    @Query() query: ListBusinessCategoriesDto,
  ): Promise<BusinessCategoriesListResponseDto> {
    return this.categoriesService.list(query);
  }
}
