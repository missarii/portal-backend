import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class AddWhatsappDto {
  @IsString()
  @IsNotEmpty({ message: 'WhatsApp number is required' })
  @Matches(/^7\d{8}$/, {
    message: 'Please enter a valid whatsapp number',
  })
  whatsappNumber: string;
}