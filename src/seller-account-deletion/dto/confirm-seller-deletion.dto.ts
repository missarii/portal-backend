import { IsEnum, IsOptional, IsString, MaxLength, IsBoolean, Equals } from 'class-validator';
import { DeletionReasonCategory } from '@prisma/client';

export class ConfirmSellerDeletionDto {
  @IsEnum(DeletionReasonCategory)
  reasonCategory: DeletionReasonCategory;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customReason?: string;

  @IsBoolean()
  @Equals(true, { message: 'You must accept the terms to delete your account' })
  termsAccepted: boolean;
}
