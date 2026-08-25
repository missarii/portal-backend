import { IsEmail, IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class VerifyEmailOtpDto {
  @IsString()
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Email should be in a proper format' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'The code is required' })
  @Length(6, 6, { message: 'The code must be exactly 6 digits' })
  @Matches(/^\d{6}$/, { message: 'The code must contain only numbers' })
  code: string;
}
