import { IsString, MinLength, MaxLength, Matches, IsOptional, IsDateString, IsEnum, ValidateIf } from 'class-validator';

export enum GenderDto {
    MALE = 'MALE',
    FEMALE = 'FEMALE',
}

export class UpdateProfileDto {
    @IsOptional()
    @ValidateIf((o) => o.fullName !== null && o.fullName !== '')
    @IsString()
    @MinLength(2, { message: 'Full name must be at least 2 characters long' })
    @MaxLength(100, { message: 'Full name must not exceed 100 characters' })
    @Matches(/^[a-zA-Z\s.'-]+$/, {
        message: 'Full name can only contain letters, spaces, dots, apostrophes, and hyphens',
    })
    fullName?: string | null;

    @IsOptional()
    @ValidateIf((o) => o.birthday !== null && o.birthday !== '')
    @IsDateString({}, { message: 'birthday must be a valid ISO 8601 date string' })
    birthday?: string | null;

    @IsOptional()
    @ValidateIf((o) => o.gender !== null && o.gender !== '')
    @IsEnum(GenderDto, { message: 'gender must be either MALE or FEMALE' })
    gender?: GenderDto | string | null;

    @IsOptional()
    @ValidateIf((o) => o.nationalityId !== null && o.nationalityId !== '')
    @IsString({ message: 'nationalityId must be a valid country ID' })
    @Matches(/^c[a-z0-9]{24}$/, { message: 'nationalityId must be a valid country ID' })
    nationalityId?: string | null;
}
