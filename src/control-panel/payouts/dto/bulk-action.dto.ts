import { IsArray, IsString, ArrayNotEmpty, IsOptional } from 'class-validator';

export class BulkProcessDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    payoutIds: string[];
}

export class BulkHoldDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    payoutIds: string[];

    @IsString()
    reason: string;
}

export class RequeueDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    payoutIds: string[];

    @IsOptional()
    @IsString()
    reason?: string;
}

export class ProcessHeldDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    payoutIds: string[];

    @IsOptional()
    @IsString()
    reason?: string;
}

export class RescheduleDto {
    @IsArray()
    @ArrayNotEmpty()
    @IsString({ each: true })
    payoutIds: string[];

    @IsString()
    reason: string;
}

export class SetStatusDto {
    @IsString()
    status: string;

    @IsOptional()
    @IsString()
    reason?: string;
}
