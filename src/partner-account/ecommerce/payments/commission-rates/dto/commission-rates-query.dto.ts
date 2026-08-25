import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CommissionRatesQueryDto {
    @IsOptional()
    @IsString()
    @MaxLength(100)
    search?: string;
}
