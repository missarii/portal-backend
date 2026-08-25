import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessAnswerResponderKind,
  Prisma,
} from '@prisma/client';
import { maskDisplayName, responseTimeLabel } from '../display-name';
import { ProfilePaginationDto } from './profile-pagination.dto';

export const QUESTION_PREVIEW_LIMIT = 2;

export const profileQuestionSelect = {
  id: true,
  body: true,
  createdAt: true,
  user: {
    select: {
      fullName: true,
    },
  },
  answer: {
    select: {
      body: true,
      responderKind: true,
      createdAt: true,
    },
  },
} satisfies Prisma.BusinessQuestionSelect;

export type ProfileQuestionRecord = Prisma.BusinessQuestionGetPayload<{
  select: typeof profileQuestionSelect;
}>;

export class ProfileAnswerDto {
  @ApiProperty()
  body: string;

  @ApiProperty({ enum: BusinessAnswerResponderKind })
  responderKind: BusinessAnswerResponderKind;

  @ApiProperty()
  responderLabel: string;

  @ApiProperty()
  answeredAt: Date;

  @ApiProperty()
  responseTimeLabel: string;
}

export class ProfileQuestionItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  body: string;

  @ApiProperty()
  askerDisplayName: string;

  @ApiProperty()
  askedAt: Date;

  @ApiPropertyOptional({ type: ProfileAnswerDto, nullable: true })
  answer: ProfileAnswerDto | null;

  static fromPrisma(row: ProfileQuestionRecord): ProfileQuestionItemDto {
    const dto = new ProfileQuestionItemDto();
    dto.id = row.id;
    dto.body = row.body;
    dto.askerDisplayName = maskDisplayName(row.user.fullName);
    dto.askedAt = row.createdAt;
    dto.answer = row.answer
      ? {
          body: row.answer.body,
          responderKind: row.answer.responderKind,
          responderLabel:
            row.answer.responderKind === BusinessAnswerResponderKind.PORTAL
              ? 'Portal'
              : 'Owner',
          answeredAt: row.answer.createdAt,
          responseTimeLabel: responseTimeLabel(
            row.createdAt,
            row.answer.createdAt,
          ),
        }
      : null;
    return dto;
  }
}

export class ProfileQuestionsPreviewDto {
  @ApiProperty()
  totalCount: number;

  @ApiProperty({ type: [ProfileQuestionItemDto] })
  items: ProfileQuestionItemDto[];
}

export class ProfileQuestionsListResponseDto {
  @ApiProperty({ type: [ProfileQuestionItemDto] })
  questions: ProfileQuestionItemDto[];

  @ApiProperty({ type: ProfilePaginationDto })
  pagination: ProfilePaginationDto;

  static create(
    questions: ProfileQuestionItemDto[],
    page: number,
    limit: number,
    total: number,
  ): ProfileQuestionsListResponseDto {
    const dto = new ProfileQuestionsListResponseDto();
    dto.questions = questions;
    dto.pagination = ProfilePaginationDto.create(page, limit, total);
    return dto;
  }
}

export class ProfileQuestionEnvelopeDto {
  @ApiProperty({ type: ProfileQuestionItemDto })
  question: ProfileQuestionItemDto;

  static create(question: ProfileQuestionItemDto): ProfileQuestionEnvelopeDto {
    const dto = new ProfileQuestionEnvelopeDto();
    dto.question = question;
    return dto;
  }
}
