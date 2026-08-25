import { Injectable, Logger } from '@nestjs/common';
import { OrderEventType, OrderStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { KoombiyoHttpService } from '../http/koombiyo-http.service';

@Injectable()
export class KoombiyoReturnService {
    private readonly logger = new Logger(KoombiyoReturnService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly koombiyo: KoombiyoHttpService,
    ) {}

    /**
     * Polls Koombiyo return notes, matches to our orders, acknowledges receipt,
     * and updates order status to RETURNED.
     * Called by nightly cron.
     */
    async syncReturns(): Promise<void> {
        let notes: any[];
        try {
            const res = await this.koombiyo.getReturnNotes();
            notes = Array.isArray(res) ? res : (res?.notes ?? res?.data ?? []);
        } catch (err: any) {
            this.logger.error(`Failed to fetch return notes: ${err.message}`);
            return;
        }

        if (!notes.length) {
            this.logger.log('No return notes from Koombiyo');
            return;
        }

        for (const note of notes) {
            const noteId = note.id ?? note.note_id ?? note.return_note_id;
            if (!noteId) continue;

            let items: any[];
            try {
                const itemsRes = await this.koombiyo.getReturnItems(Number(noteId));
                items = Array.isArray(itemsRes) ? itemsRes : (itemsRes?.items ?? itemsRes?.data ?? []);
            } catch (err: any) {
                this.logger.error(`Failed to fetch items for return note ${noteId}: ${err.message}`);
                continue;
            }

            for (const item of items) {
                const waybillNumber = item.waybill_id ?? item.waybillid ?? item.barcode;
                if (!waybillNumber) continue;

                await this.processReturnItem(waybillNumber, noteId);
            }
        }
    }

    private async processReturnItem(waybillNumber: string, noteId: any): Promise<void> {
        const koombiyoOrder = await this.prisma.koombiyoOrder.findUnique({
            where: { waybillNumber },
            include: { order: true },
        });

        if (!koombiyoOrder) {
            this.logger.warn(`Return note ${noteId}: no KoombiyoOrder for waybill ${waybillNumber}`);
            return;
        }

        const order = (koombiyoOrder as any).order as any;

        if (order.status === OrderStatus.RETURNED) {
            this.logger.log(`Order ${order.id} already RETURNED. Skipping.`);
            return;
        }

        // Acknowledge return with Koombiyo
        try {
            await this.koombiyo.receiveReturn(waybillNumber);
            this.logger.log(`Return acknowledged: waybill=${waybillNumber}, order=${order.id}`);
        } catch (err: any) {
            this.logger.error(`Failed to acknowledge return for ${waybillNumber}: ${err.message}`);
        }

        await this.prisma.$transaction(async (tx) => {
            await (tx as any).order.update({
                where: { id: order.id },
                data: { status: OrderStatus.RETURNED, statusUpdatedAt: new Date() },
            });

            await (tx as any).orderTrackingEvent.create({
                data: {
                    orderId: order.id,
                    eventType: OrderEventType.RETURN_TO_SELLER,
                    description: 'Returned parcel received back from Koombiyo',
                    happenedAt: new Date(),
                },
            });

            // Flag payout for return deduction
            const payout = await (tx as any).payout.findUnique({ where: { orderId: order.id } });
            if (payout) {
                this.logger.log(`Payout ${payout.id} flagged for return deduction — order ${order.id}`);
                await (tx as any).payout.update({
                    where: { id: payout.id },
                    data: { totalReturns: order.total },
                });
            }
        });

        this.logger.log(`Order ${order.id} marked as RETURNED`);
    }
}
