import {
    Body,
    Controller,
    HttpCode,
    HttpStatus,
    Logger,
    Post,
    Headers,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KoombiyoWebhookService } from './koombiyo-webhook.service';
import { KoombiyoWebhookPayloadDto } from '../dto/webhook-payload.dto';

@Controller('webhook/koombiyo')
export class KoombiyoWebhookController {
    private readonly logger = new Logger(KoombiyoWebhookController.name);

    constructor(
        private readonly webhookService: KoombiyoWebhookService,
        private readonly config: ConfigService,
    ) {}

    @Post()
    @HttpCode(HttpStatus.OK)
    async receive(
        @Body() body: any,
        @Headers('authorization') authHeader?: string,
    ): Promise<{ received: boolean }> {
        this.validateWebhookToken(authHeader);

        const payload: KoombiyoWebhookPayloadDto = {
            status_id: Number(body.status_id ?? body.statusid),
            status: String(body.status ?? ''),
            waybill_id: String(body.waybill_id ?? body.waybillid ?? body.barcode ?? ''),
            ...(body.weight ? { weight: String(body.weight) } : {}),
            ...(body.status_date ? { status_date: String(body.status_date) } : {}),
            ...(body.del_charge ? { del_charge: String(body.del_charge) } : {}),
        };

        this.logger.log(
            `Koombiyo webhook received: waybill=${payload.waybill_id}, status_id=${payload.status_id}, raw=${JSON.stringify(body)}`,
        );

        await this.webhookService.handle(payload);
        return { received: true };
    }

    private validateWebhookToken(authHeader?: string): void {
        const token = this.config.get<string>('KOOMBIYO_WEBHOOK_TOKEN', '');
        if (!token) return; // no token configured → open (acceptable during early testing)

        const provided = authHeader?.replace(/^Bearer\s+/i, '').trim();
        if (!provided || provided !== token) {
            throw new UnauthorizedException('Invalid webhook token');
        }
    }
}