import { IsString, Matches } from 'class-validator';

export class RequestNewMobileDto {
    @IsString()
    @Matches(/^7[0-9]{8}$/, { message: 'Mobile must be a valid Sri Lankan number (9 digits starting with 7)' })
    newMobile: string;
}
