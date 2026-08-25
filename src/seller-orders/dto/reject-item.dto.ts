import { IsOptional, IsString } from 'class-validator';

export class RejectItemDto {
    @IsString()
    @IsOptional()
    reason?: string;
}
