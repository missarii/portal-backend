import { IsString, IsNotEmpty, MinLength, Matches } from 'class-validator';

export class ResetPasswordDto {
    @IsString()
    @IsNotEmpty({ message: 'Email or Phone is required' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Identifier must be a valid 9-digit mobile starting with 7 or a valid email address',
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
