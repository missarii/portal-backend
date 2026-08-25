import { IsNotEmpty, IsString, MaxLength, Matches } from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * DTO for updating bank details
 * Requires admin approval after submission
 */
export class UpdateBankDetailsDto {
    @IsNotEmpty({ message: 'Account holder name is required' })
    @IsString()
    @MaxLength(200)
    @Transform(({ value }) => value?.trim())
    accountHolderName: string;

    @IsNotEmpty({ message: 'Account number is required' })
    @IsString()
    @MaxLength(50)
    @Matches(/^[A-Za-z0-9]+$/, {
        message: 'Account number must contain only letters and numbers',
    })
    @Transform(({ value }) => value?.trim())
    accountNumber: string;

    @IsNotEmpty({ message: 'Bank is required' })
    @IsString()
    bankId: string;

    @IsNotEmpty({ message: 'Branch is required' })
    @IsString()
    branchId: string;

    // File upload is handled via @UploadedFile() in the controller; do not include file fields in the DTO
}
