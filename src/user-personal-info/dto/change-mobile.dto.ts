import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class VerifyOldMobileDto {
    @IsString()
    @IsNotEmpty()
    code: string;
}

export class RequestNewMobileDto {
    @IsString()
    @IsNotEmpty()
    @Matches(/^7\d{8}$/, {
        message: 'Mobile number must start with 7 and have exactly 9 digits',
    })
    newMobile: string;
}

export class VerifyNewMobileDto {
    @IsString()
    @IsNotEmpty()
    code: string;
}

export class VerifyPasswordDto {
    @IsString()
    @IsNotEmpty()
    password: string;
}
