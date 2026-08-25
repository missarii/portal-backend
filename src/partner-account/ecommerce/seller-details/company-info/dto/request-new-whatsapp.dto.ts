import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class RequestNewWhatsappDto {
  @IsString()
  @IsNotEmpty({ message: 'WhatsApp number is required' })
  @Matches(/^7\d{8}$/, {
    message: 'WhatsApp number must start with 7 and have exactly 9 digits',
  })
  newWhatsapp: string;
}
