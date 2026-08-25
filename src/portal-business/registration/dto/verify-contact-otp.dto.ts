import { ApiProperty } from '@nestjs/swagger';
import { BusinessContactChannelKind } from '@prisma/client';
import { IsEnum, IsString, Length, Matches } from 'class-validator';

export class VerifyContactOtpDto {
  @ApiProperty({ enum: BusinessContactChannelKind })
  @IsEnum(BusinessContactChannelKind)
  kind: BusinessContactChannelKind;

  @ApiProperty({ example: '+94' })
  @IsString()
  countryCode: string;

  @ApiProperty({
    example: '771234567',
    description: '9-digit Sri Lankan mobile starting with 7',
  })
  @IsString()
  @Matches(/^7\d{8}$/, {
    message: 'Mobile number must start with 7 and have exactly 9 digits',
  })
  number: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  @Matches(/^\d{6}$/, { message: 'OTP must be exactly 6 digits' })
  code: string;
}
