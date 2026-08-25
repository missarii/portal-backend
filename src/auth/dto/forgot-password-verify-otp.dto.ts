import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class ForgotPasswordVerifyOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Identifier must be a valid 9-digit mobile starting with 7 or a valid email address',
    })
    identifier: string;

    @IsString()
    @IsNotEmpty({ message: 'The code is required' })
    @Matches(/^\d{6}$/, { message: 'The code must be a 6-digit number' })
    code: string;
}
