import { IsNotEmpty, IsString, Matches } from 'class-validator';

/**
 * DTO for resending forgot password OTP
 */
export class ForgotPasswordResendDto {
    @IsNotEmpty({ message: 'identifier is required' })
    @IsString()
    @Matches(/^(7\d{8}|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})$/, {
        message: 'Enter a valid mobile number (7XXXXXXXX) or email address',
    })
    identifier: string;
}
