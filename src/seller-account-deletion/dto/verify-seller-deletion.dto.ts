import { IsString, Length } from 'class-validator';

export class VerifySellerDeletionDto {
  @IsString()
  @Length(6, 6)
  otp: string;

  @IsString()
  @Length(8, 200)
  currentPassword: string;
}
