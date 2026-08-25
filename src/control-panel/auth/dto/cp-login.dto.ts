import { IsEmail, IsString, MinLength } from 'class-validator';

export class CpLoginDto {
    @IsEmail()
    email: string;

    @IsString()
    @MinLength(1)
    password: string;
}
