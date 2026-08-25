import { IsString, IsNotEmpty, Length, Matches } from 'class-validator';

export class VerifyCodeDto {
  @IsString()
  @IsNotEmpty({ message: 'The code is required' })
  @Length(6, 6, { message: 'The code must be exactly 6 digits' })
  @Matches(/^\d{6}$/, { message: 'The code must contain only numbers' })
  code: string;
}
