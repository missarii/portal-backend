import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  Res,
  Header,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ControlPanelJwtAuthGuard } from '../auth/guards/control-panel-jwt-auth.guard';
import { CpPayoutsService } from './services/cp-payouts.service';
import { ListPayoutsDto } from './dto/list-payouts.dto';
import {
  BulkProcessDto,
  BulkHoldDto,
  ProcessHeldDto,
  RescheduleDto,
  RequeueDto,
  SetStatusDto,
} from './dto/bulk-action.dto';
import { ListPaymentRecordsDto } from './dto/list-payments.dto';

/**
 * GET    /control-panel/payouts/summary               Status cards
 * GET    /control-panel/payouts                       List payouts (?groupBy=seller, ?sellerId=)
 * GET    /control-panel/payouts/export                Export current list as CSV
 * GET    /control-panel/payouts/history               Payout History (recorded payments)
 * GET    /control-panel/payouts/history/:recordId     Payout History detail
 * GET    /control-panel/payouts/:payoutId             Payout detail
 * POST   /control-panel/payouts/process               SCHEDULED → PROCESSING (bulk)
 * POST   /control-panel/payouts/process-held          ON_HOLD → PROCESSING (bulk, bypasses re-queue)
 * POST   /control-panel/payouts/reschedule            PROCESSING → SCHEDULED (bulk, rollback)
 * POST   /control-panel/payouts/hold                  SCHEDULED|PROCESSING → ON_HOLD (bulk)
 * POST   /control-panel/payouts/requeue               ON_HOLD → SCHEDULED (bulk)
 * PATCH  /control-panel/payouts/:payoutId/status      Manual status override
 * POST   /control-panel/payouts/payments              PROCESSING → PAID (type derived + upload)
 */
@UseGuards(ControlPanelJwtAuthGuard)
@Controller('control-panel/payouts')
export class CpPayoutsController {
  constructor(private readonly svc: CpPayoutsService) {}

  @Get('summary')
  getSummary() {
    return this.svc.getSummary();
  }

  @Get('export')
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="seller-payouts.csv"')
  async export(
    @Query() query: ListPayoutsDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.svc.exportPayoutsCsv(query);
    return csv;
  }

  @Get('history')
  getPayoutHistory(@Query() query: ListPaymentRecordsDto) {
    return this.svc.getPayoutHistory(query);
  }

  @Get('history/:recordId')
  getPayoutHistoryDetail(@Param('recordId') recordId: string) {
    return this.svc.getPaymentRecordDetail(recordId);
  }

  @Get()
  listPayouts(@Query() query: ListPayoutsDto) {
    return this.svc.listPayouts(query);
  }

  @Get(':payoutId')
  getPayoutDetail(@Param('payoutId') payoutId: string) {
    return this.svc.getPayoutDetail(payoutId);
  }

  @Post('process')
  @HttpCode(HttpStatus.OK)
  bulkProcess(@Body() dto: BulkProcessDto, @Request() req: any) {
    return this.svc.bulkProcess(dto, req.user.id);
  }

  @Post('process-held')
  @HttpCode(HttpStatus.OK)
  processHeld(@Body() dto: ProcessHeldDto, @Request() req: any) {
    return this.svc.processHeld(dto, req.user.id);
  }

  @Post('reschedule')
  @HttpCode(HttpStatus.OK)
  reschedule(@Body() dto: RescheduleDto, @Request() req: any) {
    return this.svc.reschedule(dto, req.user.id);
  }

  @Post('hold')
  @HttpCode(HttpStatus.OK)
  bulkHold(@Body() dto: BulkHoldDto, @Request() req: any) {
    return this.svc.bulkHold(dto, req.user.id);
  }

  @Post('requeue')
  @HttpCode(HttpStatus.OK)
  requeue(@Body() dto: RequeueDto, @Request() req: any) {
    return this.svc.requeue(dto, req.user.id);
  }

  @Patch(':payoutId/status')
  @HttpCode(HttpStatus.OK)
  setStatus(
    @Param('payoutId') payoutId: string,
    @Body() dto: SetStatusDto,
    @Request() req: any,
  ) {
    return this.svc.setStatus(payoutId, dto, req.user.id);
  }

  /**
   * Record a payment for one or more PROCESSING payouts. The payout type
   * (ORDER / SELLER / BATCH / BULK) is derived automatically from the selection.
   * "Mark As Paid" (bulk) and "Pay individually" (single) both use this.
   */
  @Post('payments')
  @UseInterceptors(FileInterceptor('document'))
  @HttpCode(HttpStatus.OK)
  async recordPayment(
    @Body('payoutIds') payoutIdsRaw: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
  ) {
    if (!file) throw new BadRequestException('Reference document is required');

    let payoutIds: string[];
    try {
      payoutIds = Array.isArray(payoutIdsRaw)
        ? payoutIdsRaw
        : JSON.parse(payoutIdsRaw);
    } catch {
      throw new BadRequestException(
        'payoutIds must be a JSON array of strings',
      );
    }

    if (!Array.isArray(payoutIds) || payoutIds.length === 0) {
      throw new BadRequestException('payoutIds must be a non-empty array');
    }

    return this.svc.recordPayment(payoutIds, file, req.user.id);
  }
}
