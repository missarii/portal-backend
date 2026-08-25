import { IsString, IsNotEmpty, Matches } from 'class-validator';

/**
 * DTO for seller password login
 * Seller can login using email or mobile + password
 */
export class SellerLoginDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;

    @IsString()
    @IsNotEmpty({ message: 'Password is required' })
    password: string;
}

/**
 * DTO for requesting login OTP
 * Seller can request OTP to email or mobile
 */
export class SellerLoginGetCodeDto {
    @IsString()
    @IsNotEmpty({ message: 'Please enter email or phone to get the code' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;
}

/**
 * DTO for verifying login OTP
 * Seller enters the 6-digit code sent to email or mobile
 */
export class SellerLoginVerifyCodeDto {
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
