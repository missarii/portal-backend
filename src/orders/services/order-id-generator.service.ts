import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class OrderIdGeneratorService {
  constructor(private readonly prisma: PrismaService) {}

  private formatDate(date: Date): string {
    const yy = String(date.getFullYear()).slice(-2);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yy}${mm}${dd}`;
  }

  async nextPurchaseId(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ): Promise<string> {
    const seq = await tx.sequence.upsert({
      where: { name: 'purchase_id' },
      update: { current: { increment: 1 } },
      create: { name: 'purchase_id', current: 1 },
    });
    const date = this.formatDate(new Date());
    return `P${date}${String(seq.current).padStart(6, '0')}`;
  }

  async nextOrderId(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ): Promise<string> {
    const seq = await tx.sequence.upsert({
      where: { name: 'order_id' },
      update: { current: { increment: 1 } },
      create: { name: 'order_id', current: 1 },
    });
    const date = this.formatDate(new Date());
    return `${date}${String(seq.current).padStart(8, '0')}`;
  }

  async nextTrackingNumber(
    tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0],
  ): Promise<string> {
    return this.nextOrderId(tx);
  }
}
