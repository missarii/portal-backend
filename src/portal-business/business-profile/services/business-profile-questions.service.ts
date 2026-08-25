import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateBusinessQuestionDto } from '../dto/create-business-question.dto';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import {
  ProfileQuestionEnvelopeDto,
  ProfileQuestionItemDto,
  ProfileQuestionsListResponseDto,
  profileQuestionSelect,
} from '../dto/profile-question-response.dto';
import { BusinessProfileListingService } from './business-profile-listing.service';

@Injectable()
export class BusinessProfileQuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listing: BusinessProfileListingService,
  ) {}

  async list(
    businessId: string,
    query: ProfilePageQueryDto,
  ): Promise<ProfileQuestionsListResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [total, rows] = await Promise.all([
      this.prisma.businessQuestion.count({
        where: { businessId: business.id },
      }),
      this.prisma.businessQuestion.findMany({
        where: { businessId: business.id },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: profileQuestionSelect,
      }),
    ]);

    return ProfileQuestionsListResponseDto.create(
      rows.map((row) => ProfileQuestionItemDto.fromPrisma(row)),
      page,
      limit,
      total,
    );
  }

  async create(
    userId: string,
    businessId: string,
    dto: CreateBusinessQuestionDto,
  ): Promise<ProfileQuestionEnvelopeDto> {
    const business = await this.listing.requireApproved(businessId);
    const row = await this.prisma.businessQuestion.create({
      data: {
        businessId: business.id,
        userId,
        body: dto.body.trim(),
      },
      select: profileQuestionSelect,
    });
    return ProfileQuestionEnvelopeDto.create(
      ProfileQuestionItemDto.fromPrisma(row),
    );
  }
}
