import { IsString, IsNotEmpty, Matches, MinLength, IsBoolean } from 'class-validator';

/**
 * DTO for initiating seller signup with mobile, password, and terms acceptance
 * Step 1: Seller provides mobile + password + confirm password + terms
 */
export class SellerSignupInitiateDto {
    @IsString()
    @IsNotEmpty({ message: 'Phone no is required' })
    @Matches(/^7\d{8}$/, {
        message: 'Mobile number must start with 7 and have exactly 9 digits',
    })
    mobile: string;

    @IsString()
    @IsNotEmpty({ message: 'Password is required' })
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~])[A-Za-z\d@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~]{8,}$/, {
        message: 'Password must contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character (@, #, &, *, etc.)',
    })
    password: string;

    @IsString()
    @IsNotEmpty({ message: 'Confirm password is required' })
    confirmPassword: string;

    @IsBoolean()
    @IsNotEmpty({ message: 'Please agree to terms to sign up' })
    termsAccepted: boolean;
}
