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
import { OptionalJwtAuthGuard } from '../../../auth/guards/optional-jwt-auth.guard';
import { CreateBusinessQuestionDto } from '../dto/create-business-question.dto';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import {
  ProfileQuestionEnvelopeDto,
  ProfileQuestionsListResponseDto,
} from '../dto/profile-question-response.dto';
import { BusinessProfileQuestionsService } from '../services/business-profile-questions.service';

@ApiTags('Portal Business — Profile')
@Controller('portal-business/profile/:businessId/questions')
export class BusinessProfileQuestionsController {
  constructor(
    private readonly questionsService: BusinessProfileQuestionsService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'List questions and answers for an APPROVED listing' })
  @ApiOkResponse({ type: ProfileQuestionsListResponseDto })
  list(
    @Param('businessId') businessId: string,
    @Query() query: ProfilePageQueryDto,
  ): Promise<ProfileQuestionsListResponseDto> {
    return this.questionsService.list(businessId, query);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Ask a question about this business' })
  @ApiOkResponse({ type: ProfileQuestionEnvelopeDto })
  create(
    @Req() req: { user: { id: string } },
    @Param('businessId') businessId: string,
    @Body() dto: CreateBusinessQuestionDto,
  ): Promise<ProfileQuestionEnvelopeDto> {
    return this.questionsService.create(req.user.id, businessId, dto);
  }
}
