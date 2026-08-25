import { IsNotEmpty } from 'class-validator';

export class SendOtpDto {
  @IsNotEmpty()
  mobile: string; // raw input like 771234567
}