import { IsOptional, IsEnum, IsDateString } from 'class-validator';

export enum PaymentSummaryPeriod {
    LAST_7_DAYS  = 'last7days',
    THIS_MONTH   = 'thisMonth',
    LAST_30_DAYS = 'last30days',
    LAST_90_DAYS = 'last90days',
    LAST_YEAR    = 'lastYear',
    LIFETIME     = 'lifetime',
    CUSTOM       = 'custom',
}

export class PaymentSummaryQueryDto {
    @IsOptional()
    @IsEnum(PaymentSummaryPeriod)
    period?: PaymentSummaryPeriod = PaymentSummaryPeriod.THIS_MONTH;

    @IsOptional()
    @IsDateString()
    from?: string;

    @IsOptional()
    @IsDateString()
    to?: string;
}
