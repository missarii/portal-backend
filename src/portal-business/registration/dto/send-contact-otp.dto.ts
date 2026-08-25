import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class SendContactOtpDto {
  @ApiProperty({
    example: '771234567',
    description: '9-digit Sri Lankan mobile starting with 7',
  })
  @IsString()
  @Matches(/^7\d{8}$/, {
    message: 'Mobile number must start with 7 and have exactly 9 digits',
  })
  number: string;
}
