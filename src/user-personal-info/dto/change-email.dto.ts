import { IsString, IsEmail } from 'class-validator';

export class VerifyOldEmailDto {
    @IsString()
    code: string;
}

export class RequestNewEmailDto {
    @IsEmail()
    newEmail: string;
}

export class VerifyNewEmailDto {
    @IsString()
    code: string;
}
