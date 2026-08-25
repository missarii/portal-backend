import { IsOptional, IsString, Length } from 'class-validator';

export class VerifyDeletionDto {
  @IsString()
  @Length(6, 6)
  otp: string;

  @IsOptional()
  @IsString()
  @Length(8, 200)
  currentPassword?: string;
}
