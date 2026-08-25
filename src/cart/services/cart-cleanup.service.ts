import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CartCleanupService {
    private readonly logger = new Logger(CartCleanupService.name);
    private readonly RETENTION_DAYS = 7;

    constructor(private readonly prisma: PrismaService) {}

    @Cron(CronExpression.EVERY_DAY_AT_3AM)
    async purgeStaleValidationLogs() {
        const cutoff = new Date(Date.now() - this.RETENTION_DAYS * 24 * 60 * 60 * 1000);

        const [{ count: logCount }, { count: itemCount }] = await Promise.all([
            // Delete change logs older than 7 days
            this.prisma.cartValidationLog.deleteMany({
                where: { createdAt: { lt: cutoff } },
            }),
            // Delete cart items that have been soft-hidden for 7+ days
            // updatedAt reflects when isHidden was last set — reliable proxy for hide date
            this.prisma.cartItem.deleteMany({
                where: { isHidden: true, updatedAt: { lt: cutoff } },
            }),
        ]);

        if (logCount > 0 || itemCount > 0) {
            this.logger.log(
                `Purged ${logCount} stale validation log(s) and ${itemCount} hidden cart item(s) older than ${this.RETENTION_DAYS} days`,
            );
        }
    }
}
