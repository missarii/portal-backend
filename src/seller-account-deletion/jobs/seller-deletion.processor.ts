import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { SellerAnonymizationService } from '../services/seller-anonymization.service';
import { DeletionAuditService } from '../../account-deletion/services/deletion-audit.service';

interface DeletionJobData {
  sellerId: string;
}

@Processor('seller-account-deletion')
export class SellerDeletionProcessor extends WorkerHost {
  private readonly logger = new Logger(SellerDeletionProcessor.name);

  constructor(
    private prisma: PrismaService,
    private anonymizationService: SellerAnonymizationService,
    private auditService: DeletionAuditService,
  ) {
    super();
  }

  async process(job: Job<DeletionJobData>): Promise<void> {
    const { sellerId } = job.data;

    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId },
      select: { status: true },
    });

    // Idempotency guard: seller may have recovered via login before job fired
    if (!seller || seller.status !== 'PENDING_DELETION') {
      this.logger.log(`Seller ${sellerId} is no longer PENDING_DELETION — skipping`);
      return;
    }

    const request = await this.prisma.sellerDeletionRequest.findFirst({
      where: { sellerId, status: 'PENDING_DELETION' },
      orderBy: { initiatedAt: 'desc' },
    });

    await this.prisma.sellerDeletionRequest.updateMany({
      where: { sellerId, status: 'PENDING_DELETION' },
      data: { status: 'PROCESSING' },
    });

    await this.auditService.log('SELLER', sellerId, 'DELETION_JOB_STARTED', request?.id);

    try {
      await this.anonymizationService.anonymize(sellerId);

      await this.prisma.sellerDeletionRequest.updateMany({
        where: { sellerId, status: 'PROCESSING' },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      await this.auditService.log('SELLER', sellerId, 'DELETION_JOB_COMPLETED', request?.id);
      this.logger.log(`Seller ${sellerId} anonymization completed`);
    } catch (error) {
      // Reset status so the next retry attempt can proceed
      await this.prisma.sellerDeletionRequest.updateMany({
        where: { sellerId, status: 'PROCESSING' },
        data: { status: 'PENDING_DELETION' },
      });
      await this.prisma.sellerAccount.update({
        where: { id: sellerId },
        data: { status: 'PENDING_DELETION' },
      });
      await this.auditService.log('SELLER', sellerId, 'DELETION_JOB_FAILED', request?.id, {
        error: error.message,
        attempt: job.attemptsMade,
      });
      this.logger.error(`Seller ${sellerId} anonymization failed (attempt ${job.attemptsMade}): ${error.message}`);
      throw error; // BullMQ retries based on job options
    }
  }
}
