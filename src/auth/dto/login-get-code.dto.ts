import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class LoginGetCodeDto {
    @IsString()
    @IsNotEmpty({ message: 'Please enter email or phone to get the code' })
    @Matches(/^(7\d{8}|[^\s@]+@[^\s@]+\.[^\s@]+)$/, {
        message: 'Please enter a valid email or phone',
    })
    identifier: string;
}
