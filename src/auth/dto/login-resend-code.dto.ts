import { IsString, IsNotEmpty, Matches } from 'class-validator';

/**
 * DTO for resending login OTP
 * User can request OTP resend to email or mobile during login
 */
export class LoginResendCodeDto {
    @IsString()
    @IsNotEmpty({ message: 'Please enter email or phone to resend the code' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;
}
