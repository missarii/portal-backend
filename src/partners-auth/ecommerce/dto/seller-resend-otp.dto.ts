import { IsString, IsNotEmpty, Matches } from 'class-validator';

/**
 * DTO for resending OTP during seller signup
 */
export class SellerResendOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Identifier is required' })
    identifier: string; // Can be mobile or email
}

/**
 * DTO for resending mobile OTP
 */
export class SellerResendMobileOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Phone no is required' })
    @Matches(/^7\d{8}$/, {
        message: 'Mobile number must start with 7 and have exactly 9 digits',
    })
    mobile: string;
}
