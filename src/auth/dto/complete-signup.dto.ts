import { IsNotEmpty, IsEmail, IsOptional, MinLength } from 'class-validator';

export class CompleteSignupDto {
  @IsNotEmpty()
  mobile: string; // +9477...

  @IsNotEmpty()
  @MinLength(8)
  password: string;

  @IsNotEmpty()
  confirmPassword: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  fullName?: string;
}