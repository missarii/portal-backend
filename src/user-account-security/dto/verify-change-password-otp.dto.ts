import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class VerifyChangePasswordOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'The code is required' })
    @Matches(/^\d{6}$/, { message: 'The code must be a 6-digit number' })
    code: string;
}
