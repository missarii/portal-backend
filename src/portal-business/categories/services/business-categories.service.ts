import { Injectable } from '@nestjs/common';
import { BusinessCategoryKind, Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  BusinessCategoriesListResponseDto,
  businessCategoryItemSelect,
} from '../dto/business-category-response.dto';
import { ListBusinessCategoriesDto } from '../dto/list-business-categories.dto';

@Injectable()
export class BusinessCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    params: ListBusinessCategoriesDto,
  ): Promise<BusinessCategoriesListResponseDto> {
    const where: Prisma.BusinessCategoryWhereInput = {
      isActive: true,
    };

    if (params.kind) {
      where.kind = params.kind;
    }

    if (params.showOnHome === true) {
      where.showOnHome = true;
    }

    if (params.parentId === null) {
      where.parentId = null;
      where.kind = BusinessCategoryKind.L1;
    } else if (params.parentId) {
      where.parentId = params.parentId;
    }

    if (params.q?.trim()) {
      where.name = { contains: params.q.trim(), mode: 'insensitive' };
    }

    const rows = await this.prisma.businessCategory.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: businessCategoryItemSelect,
    });

    return BusinessCategoriesListResponseDto.fromPrisma(rows);
  }
}
