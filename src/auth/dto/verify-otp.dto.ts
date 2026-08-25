import { IsString, IsNotEmpty, Matches, Length } from 'class-validator';

export class VerifyOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Phone no is required' })
  @Matches(/^7\d{8}$/, {
    message: 'Mobile number must start with 7 and have exactly 9 digits',
  })
  mobile: string;

  @IsString()
  @IsNotEmpty({ message: 'The code is required' })
  @Length(6, 6, { message: 'The code must be exactly 6 digits' })
  @Matches(/^\d{6}$/, { message: 'The code must contain only numbers' })
  code: string;
}
