import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/guards/jwt-auth.guard';
import { ProfilePageQueryDto } from '../../business-profile/dto/profile-page-query.dto';
import {
  ProfileQuestionEnvelopeDto,
  ProfileQuestionsListResponseDto,
} from '../../business-profile/dto/profile-question-response.dto';
import { AnswerBusinessQuestionDto } from '../dto/answer-business-question.dto';
import { ManageBusinessQuestionsService } from '../services/manage-business-questions.service';

@ApiTags('Portal Business — Manage Business Questions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('portal-business/manage-business/:businessId/questions')
export class ManageBusinessQuestionsController {
  constructor(
    private readonly questionsService: ManageBusinessQuestionsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List questions asked on this listing' })
  @ApiOkResponse({ type: ProfileQuestionsListResponseDto })
  list(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Query() query: ProfilePageQueryDto,
  ): Promise<ProfileQuestionsListResponseDto> {
    return this.questionsService.list(
      req.user.id,
      businessId,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Post(':questionId/answer')
  @ApiOperation({ summary: 'Answer a question as the listing owner' })
  @ApiOkResponse({ type: ProfileQuestionEnvelopeDto })
  answer(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Param('questionId') questionId: string,
    @Body() dto: AnswerBusinessQuestionDto,
  ): Promise<ProfileQuestionEnvelopeDto> {
    return this.questionsService.answer(
      req.user.id,
      businessId,
      questionId,
      dto,
    );
  }
}
