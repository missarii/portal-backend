import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { DeletionAuditEvent, DeletionAccountType } from '@prisma/client';
import { hashIdentifier } from '../../common/helpers/identifier-hash.helper';

@Injectable()
export class DeletionAuditService {
  constructor(private prisma: PrismaService) {}

  async log(
    accountType: DeletionAccountType,
    accountId: string,
    event: DeletionAuditEvent,
    requestId?: string,
    details?: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.deletionAuditLog.create({
      data: {
        accountType,
        accountIdHash: hashIdentifier(accountId),
        requestId,
        event,
        details: (details ?? {}) as any,
      },
    });
  }
}
