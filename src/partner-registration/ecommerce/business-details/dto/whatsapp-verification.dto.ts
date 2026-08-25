import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class SendWhatsappOtpDto {
    @IsNotEmpty({ message: 'WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    whatsappNumber: string;
}

export class VerifyWhatsappOtpDto {
    @IsNotEmpty({ message: 'WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    whatsappNumber: string;

    @IsNotEmpty({ message: 'OTP code is required' })
    @IsString()
    @Matches(/^[0-9]{6}$/, { message: 'OTP must be exactly 6 digits' })
    code: string;
}

export class ResendWhatsappOtpDto {
    @IsNotEmpty({ message: 'WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    whatsappNumber: string;
}
