import { IsString, IsNotEmpty, Matches, Length, IsBoolean } from 'class-validator';

export class SignupMobileDto {
  @IsString()
  @IsNotEmpty({ message: 'Phone no is required' })
  @Matches(/^7\d{8}$/, {
    message: 'Mobile number must start with 7 and have exactly 9 digits',
  })
  mobile: string;

  @IsBoolean()
  @IsNotEmpty({ message: 'Please agree to terms to sign up' })
  termsAccepted: boolean;
}
