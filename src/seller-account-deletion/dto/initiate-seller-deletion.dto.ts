import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { DeletionReasonCategory, DeletionVerificationMethod } from '@prisma/client';

export class InitiateSellerDeletionDto {
  @IsEnum(DeletionReasonCategory)
  reasonCategory: DeletionReasonCategory;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  customReason?: string;

  @IsEnum(DeletionVerificationMethod)
  verificationMethod: DeletionVerificationMethod;
}
