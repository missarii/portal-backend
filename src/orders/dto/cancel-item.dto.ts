import { IsOptional, IsString } from 'class-validator';

export class CancelItemDto {
    @IsString()
    @IsOptional()
    reason?: string;
}
