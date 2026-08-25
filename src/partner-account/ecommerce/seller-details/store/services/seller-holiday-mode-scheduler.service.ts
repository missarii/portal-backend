import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { CART_VALIDATION_QUEUE } from '../../../../../cart/processors/cart-validation.processor';

/**
 * Seller Holiday Mode Scheduler Service
 * Automatically checks all sellers daily and activates holiday mode for inactive sellers
 *
 * Schedule: Runs every day at 2:00 AM (server time)
 * Purpose: Protects order quality and buyer experience by pausing stores of inactive sellers
 */
@Injectable()
export class SellerHolidayModeSchedulerService {
    private readonly logger = new Logger(SellerHolidayModeSchedulerService.name);
    private readonly INACTIVITY_DAYS = 180;

    constructor(
        private prisma: PrismaService,
        @InjectQueue(CART_VALIDATION_QUEUE) private readonly cartValidationQueue: Queue,
    ) { }

    /**
     * Cron job that runs daily at 2:00 AM
     * Checks all sellers and activates holiday mode for those inactive for 180+ days
     */
    @Cron(CronExpression.EVERY_DAY_AT_2AM)
    async checkAndActivateHolidayModeForInactiveSellers() {
        this.logger.log('Starting daily holiday mode check for inactive sellers...');

        try {
            // Calculate the cutoff date (180 days ago)
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - this.INACTIVITY_DAYS);

            // Find all sellers who:
            // 1. Have lastLoginAt older than 180 days
            // 2. Have an active store
            // 3. Store is NOT already in holiday mode
            const inactiveSellers = await this.prisma.sellerAccount.findMany({
                where: {
                    lastLoginAt: {
                        lte: cutoffDate, // Last login is less than or equal to cutoff date
                        not: null, // Must have logged in at least once
                    },
                    status: 'ACTIVE',
                    store: {
                        isHolidayMode: false, // Store not already in holiday mode
                    },
                },
                include: {
                    store: true,
                },
            });

            if (inactiveSellers.length === 0) {
                this.logger.log('No inactive sellers found requiring holiday mode activation');
                return;
            }

            this.logger.log(`Found ${inactiveSellers.length} inactive sellers. Activating holiday mode...`);

            // Activate holiday mode for each inactive seller
            let successCount = 0;
            let errorCount = 0;

            for (const seller of inactiveSellers) {
                try {
                    if (!seller.store) {
                        this.logger.warn(`Seller ${seller.partnerId} has no store, skipping...`);
                        continue;
                    }

                    const daysSinceLastLogin = Math.floor(
                        (Date.now() - new Date(seller.lastLoginAt!).getTime()) / (1000 * 60 * 60 * 24)
                    );

                    // Activate holiday mode
                    await this.prisma.store.update({
                        where: { sellerId: seller.id },
                        data: {
                            isHolidayMode: true,
                            holidayModeStartDate: new Date(),
                            holidayModeEndDate: null, // Indefinite until deactivated
                            holidayModeAutoEnabled: true,
                        },
                    });

                    successCount++;
                    this.logger.log(
                        `✓ Auto-activated holiday mode for seller ${seller.partnerId} (${daysSinceLastLogin} days inactive)`
                    );
                    await this.cartValidationQueue.add('store-holiday-enable', { sellerId: seller.id });
                } catch (error) {
                    errorCount++;
                    this.logger.error(
                        `✗ Failed to activate holiday mode for seller ${seller.partnerId}: ${error.message}`,
                        error.stack
                    );
                }
            }

            this.logger.log(
                `Holiday mode activation completed: ${successCount} successful, ${errorCount} failed`
            );
        } catch (error) {
            this.logger.error('Error during holiday mode check:', error.stack);
        }
    }

    /**
     * Manual trigger for testing or admin use
     * Can be called via API endpoint if needed
     */
    async manualTrigger(): Promise<{
        success: boolean;
        message: string;
        activated: number;
        failed: number
    }> {
        this.logger.log('Manual trigger of holiday mode check initiated');

        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - this.INACTIVITY_DAYS);

            const inactiveSellers = await this.prisma.sellerAccount.findMany({
                where: {
                    lastLoginAt: {
                        lte: cutoffDate,
                        not: null,
                    },
                    status: 'ACTIVE',
                    store: {
                        isHolidayMode: false,
                    },
                },
                include: {
                    store: true,
                },
            });

            let successCount = 0;
            let errorCount = 0;

            for (const seller of inactiveSellers) {
                try {
                    if (!seller.store) continue;

                    await this.prisma.store.update({
                        where: { sellerId: seller.id },
                        data: {
                            isHolidayMode: true,
                            holidayModeStartDate: new Date(),
                            holidayModeEndDate: null,
                            holidayModeAutoEnabled: true,
                        },
                    });

                    successCount++;
                } catch (error) {
                    errorCount++;
                    this.logger.error(`Failed to activate for ${seller.partnerId}:`, error.message);
                }
            }

            return {
                success: true,
                message: `Processed ${inactiveSellers.length} inactive sellers`,
                activated: successCount,
                failed: errorCount,
            };
        } catch (error) {
            this.logger.error('Manual trigger failed:', error.stack);
            return {
                success: false,
                message: `Error: ${error.message}`,
                activated: 0,
                failed: 0,
            };
        }
    }
}
