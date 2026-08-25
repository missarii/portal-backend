import { IsString, IsNotEmpty, Matches } from 'class-validator';

export class ResendOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Phone no is required' })
  @Matches(/^7\d{8}$/, {
    message: 'Mobile number must start with 7 and have exactly 9 digits',
  })
  mobile: string;
}
