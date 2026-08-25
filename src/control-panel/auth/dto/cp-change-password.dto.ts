import { IsString, MinLength } from 'class-validator';

export class CpChangePasswordDto {
    @IsString()
    currentPassword: string;

    @IsString()
    @MinLength(8)
    newPassword: string;
}
