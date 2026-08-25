import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessAnswerResponderKind,
  BusinessListingStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  ProfileQuestionEnvelopeDto,
  ProfileQuestionItemDto,
  ProfileQuestionsListResponseDto,
  profileQuestionSelect,
} from '../../business-profile/dto/profile-question-response.dto';
import { AnswerBusinessQuestionDto } from '../dto/answer-business-question.dto';

@Injectable()
export class ManageBusinessQuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    ownerUserId: string,
    businessId: string,
    page: number,
    limit: number,
  ): Promise<ProfileQuestionsListResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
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
      rows.map(ProfileQuestionItemDto.fromPrisma),
      page,
      limit,
      total,
    );
  }

  async answer(
    ownerUserId: string,
    businessId: string,
    questionId: string,
    dto: AnswerBusinessQuestionDto,
  ): Promise<ProfileQuestionEnvelopeDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const question = await this.prisma.businessQuestion.findFirst({
      where: { id: questionId, businessId: business.id },
      select: { id: true, answer: { select: { id: true } } },
    });
    if (!question) {
      throw new NotFoundException('Question not found');
    }
    if (question.answer) {
      throw new ConflictException('This question already has an answer');
    }

    await this.prisma.businessAnswer.create({
      data: {
        questionId: question.id,
        responderKind: BusinessAnswerResponderKind.OWNER,
        responderUserId: ownerUserId,
        body: dto.body.trim(),
      },
    });

    const row = await this.prisma.businessQuestion.findUniqueOrThrow({
      where: { id: question.id },
      select: profileQuestionSelect,
    });
    return ProfileQuestionEnvelopeDto.create(
      ProfileQuestionItemDto.fromPrisma(row),
    );
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<{ id: string }> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: { id: true },
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }
}
