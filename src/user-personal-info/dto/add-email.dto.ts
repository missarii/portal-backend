import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class AddEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Please enter a valid email' })
  email: string;
}
