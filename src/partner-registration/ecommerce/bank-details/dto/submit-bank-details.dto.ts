import { IsNotEmpty, IsString, MaxLength, IsOptional, Matches } from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * DTO for submitting bank details (Step 3 of seller registration)
 */
export class SubmitBankDetailsDto {
    @IsNotEmpty({ message: 'Account holder name is required' })
    @IsString({ message: 'Account holder name must be a string' })
    @MaxLength(200, { message: 'Account holder name must not exceed 200 characters' })
    @Transform(({ value }) => value?.trim())
    accountHolderName: string;

    @IsNotEmpty({ message: 'Account number is required' })
    @IsString({ message: 'Account number must be a string' })
    @MaxLength(50, { message: 'Account number must not exceed 50 characters' })
    @Matches(/^[A-Za-z0-9]+$/, {
        message: 'Account number must contain only letters and numbers (no spaces or special characters)'
    })
    @Transform(({ value }) => value?.trim())
    accountNumber: string;

    @IsNotEmpty({ message: 'Bank is required' })
    @IsString({ message: 'Bank ID must be a string' })
    bankId: string;

    @IsNotEmpty({ message: 'Branch is required' })
    @IsString({ message: 'Branch ID must be a string' })
    branchId: string;


    // ==================== FILE UPLOAD FIELDS ====================
    // These fields are populated by FileFieldsInterceptor from multipart/form-data
    // They should not be validated here as they are handled separately

    @IsOptional()
    bankStatement?: any;
}
