import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { BuyerAnonymizationService } from '../services/buyer-anonymization.service';
import { DeletionAuditService } from '../services/deletion-audit.service';
import { WishlistService } from '../../wishlist/services/wishlist.service';

interface DeletionJobData {
  userId: string;
}

@Processor('buyer-account-deletion')
export class BuyerDeletionProcessor extends WorkerHost {
  private readonly logger = new Logger(BuyerDeletionProcessor.name);

  constructor(
    private prisma: PrismaService,
    private anonymizationService: BuyerAnonymizationService,
    private auditService: DeletionAuditService,
    private wishlistService: WishlistService,
  ) {
    super();
  }

  async process(job: Job<DeletionJobData>): Promise<void> {
    const { userId } = job.data;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { status: true },
    });

    // Idempotency guard: user may have recovered via login before job fired
    if (!user || user.status !== 'PENDING_DELETION') {
      this.logger.log(`Buyer ${userId} is no longer PENDING_DELETION — skipping`);
      return;
    }

    const request = await this.prisma.accountDeletionRequest.findFirst({
      where: { userId, status: 'PENDING_DELETION' },
      orderBy: { initiatedAt: 'desc' },
    });

    await this.prisma.accountDeletionRequest.updateMany({
      where: { userId, status: 'PENDING_DELETION' },
      data: { status: 'PROCESSING' },
    });

    await this.auditService.log('BUYER', userId, 'DELETION_JOB_STARTED', request?.id);

    try {
      await this.wishlistService.invalidateCache(userId);
      await this.anonymizationService.anonymize(userId);

      await this.prisma.accountDeletionRequest.updateMany({
        where: { userId, status: 'PROCESSING' },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      await this.auditService.log('BUYER', userId, 'DELETION_JOB_COMPLETED', request?.id);
      this.logger.log(`Buyer ${userId} anonymization completed`);
    } catch (error) {
      // Reset status so the next retry attempt can proceed
      await this.prisma.accountDeletionRequest.updateMany({
        where: { userId, status: 'PROCESSING' },
        data: { status: 'PENDING_DELETION' },
      });
      await this.prisma.user.update({
        where: { id: userId },
        data: { status: 'PENDING_DELETION' },
      });
      await this.auditService.log('BUYER', userId, 'DELETION_JOB_FAILED', request?.id, {
        error: error.message,
        attempt: job.attemptsMade,
      });
      this.logger.error(`Buyer ${userId} anonymization failed (attempt ${job.attemptsMade}): ${error.message}`);
      throw error; // BullMQ retries based on job options
    }
  }
}
