import { IsString, IsNotEmpty, IsEmail, Matches, Length } from 'class-validator';

/**
 * DTO for adding email during seller signup
 * Step 3: Seller provides email address for verification
 */
export class SellerAddEmailDto {
    @IsString()
    @IsNotEmpty({ message: 'Phone no is required' })
    @Matches(/^7\d{8}$/, {
        message: 'Mobile number must start with 7 and have exactly 9 digits',
    })
    mobile: string;

    @IsString()
    @IsNotEmpty({ message: 'Email is required' })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    email: string;
}

/**
 * DTO for verifying email OTP and completing signup
 * Step 4: Seller enters the 6-digit OTP sent to their email
 */
export class SellerVerifyEmailOtpDto {
    @IsString()
    @IsNotEmpty({ message: 'Phone no is required' })
    @Matches(/^7\d{8}$/, {
        message: 'Mobile number must start with 7 and have exactly 9 digits',
    })
    mobile: string;

    @IsString()
    @IsNotEmpty({ message: 'Email is required' })
    @IsEmail({}, { message: 'Please provide a valid email address' })
    email: string;

    @IsString()
    @IsNotEmpty({ message: 'The code is required' })
    @Length(6, 6, { message: 'The code must be exactly 6 digits' })
    @Matches(/^\d{6}$/, { message: 'The code must contain only numbers' })
    code: string;
}
