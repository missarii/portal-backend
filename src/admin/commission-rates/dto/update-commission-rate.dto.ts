import { IsNumber, Min, Max } from 'class-validator';

export class UpdateCommissionRateDto {
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(100)
    rate: number;
}
