import { IsString, IsNotEmpty, Matches, MinLength } from 'class-validator';

/**
 * DTO for requesting password reset OTP
 * Seller can request OTP to email or mobile
 */
export class SellerForgotPasswordRequestDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;
}

/**
 * DTO for verifying password reset OTP
 * Seller enters the 6-digit code sent to email or mobile
 */
export class SellerForgotPasswordVerifyOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;

    @IsString()
    @IsNotEmpty({ message: 'The code is required' })
    @Matches(/^\d{6}$/, { message: 'The code must be a 6-digit number' })
    code: string;
}

/**
 * DTO for resetting password with new password
 * Seller enters new password after OTP verification
 */
export class SellerResetPasswordDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;

    @IsString()
    @IsNotEmpty({ message: 'New password is required' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~])[A-Za-z\d@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~]{8,}$/, {
        message:
            'Password must contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character (@, #, &, *, etc.)',
    })
    newPassword: string;

    @IsString()
    @IsNotEmpty({ message: 'Confirm password is required' })
    confirmPassword: string;
}

/**
 * DTO for resending forgot password OTP
 * Seller can request OTP resend to email or mobile
 */
export class SellerForgotPasswordResendOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;
}
