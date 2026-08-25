import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class LoginDto {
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
