import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { BusinessInternalService } from '../services/business-internal.service';

/**
 * Internal / test helpers for Portal Business (no auth — same style as
 * /admin/test-utils and /internal/cleanup).
 */
@ApiTags('Portal Business — Internal')
@Controller('portal-business/internal')
export class BusinessInternalController {
  constructor(private readonly internalService: BusinessInternalService) {}

  /**
   * DELETE /portal-business/internal/email/:email
   * Optional ?businessId=PP-LK-BS-... to reset one listing; otherwise all.
   */
  @Delete('email/:email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Reset Portal Business listing(s) for buyer email (internal). Optional businessId targets one.',
  })
  @ApiQuery({
    name: 'businessId',
    required: false,
    description: 'Public businessId to delete a single listing',
  })
  resetByEmail(
    @Param('email') email: string,
    @Query('businessId') businessId?: string,
  ) {
    return this.internalService.resetBusinessByEmail(email, businessId);
  }
}
