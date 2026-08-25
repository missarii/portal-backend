import {
    IsString,
    IsNotEmpty,
    MaxLength,
} from 'class-validator';

/**
 * DTO for updating company info (COMPANY type only)
 * Requires admin approval after submission
 */
export class UpdateCompanyInfoDto {
    @IsNotEmpty({ message: 'Legal name is required' })
    @IsString()
    @MaxLength(200)
    legalName: string;

    @IsNotEmpty({ message: 'Legal form is required' })
    @IsString()
    @MaxLength(100)
    legalForm: string;

    @IsNotEmpty({ message: 'Business registration number is required' })
    @IsString()
    @MaxLength(50)
    businessRegistrationNumber: string;
}