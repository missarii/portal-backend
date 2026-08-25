import { IsOptional, IsEnum, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentRecordType } from '@prisma/client';

export class ListPaymentRecordsDto {
    @IsOptional()
    @IsEnum(PaymentRecordType)
    type?: PaymentRecordType;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 20;
}
