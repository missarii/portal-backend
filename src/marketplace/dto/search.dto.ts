import { IsOptional, IsString, MinLength } from 'class-validator';

export class SuggestionsQueryDto {
    @IsOptional()
    @IsString()
    q?: string;
}

export class RecordSearchDto {
    @IsString()
    @MinLength(1)
    term: string;
}

export class ClearTermParamDto {
    @IsString()
    @MinLength(1)
    term: string;
}
