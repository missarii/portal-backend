import { Injectable } from '@nestjs/common';
import { BusinessCategoryKind } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  BusinessCategoryItemDto,
  businessCategoryItemSelect,
} from '../../categories/dto/business-category-response.dto';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { ExploreTrendingCategoriesResponseDto } from '../dto/explore-trending-categories-response.dto';

@Injectable()
export class TrendingCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    query: ExplorePageQueryDto,
  ): Promise<ExploreTrendingCategoriesResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      isActive: true,
      kind: BusinessCategoryKind.L1,
      showOnHome: true,
    };

    const [total, rows] = await Promise.all([
      this.prisma.businessCategory.count({ where }),
      this.prisma.businessCategory.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
        select: businessCategoryItemSelect,
      }),
    ]);

    return ExploreTrendingCategoriesResponseDto.create(
      rows.map((row) => BusinessCategoryItemDto.fromPrisma(row)),
      page,
      limit,
      total,
    );
  }
}
