import { IsNumber, IsString, IsOptional } from 'class-validator';
import { Type } from 'class-transformer';

export class KoombiyoWebhookPayloadDto {
    @Type(() => Number)
    @IsNumber()
    status_id: number;

    @IsString()
    status: string;

    @IsString()
    waybill_id: string;

    @IsOptional()
    @IsString()
    weight?: string;

    @IsOptional()
    @IsString()
    status_date?: string;

    @IsOptional()
    @IsString()
    del_charge?: string;
}
