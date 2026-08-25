import {
    IsEnum,
    IsString,
    IsOptional,
    IsNotEmpty,
    MaxLength,
    ValidateIf,
    Matches,
} from 'class-validator';
import { BusinessType, IdType } from '@prisma/client';

export class SubmitBusinessDetailsDto {
    @IsEnum(BusinessType, { message: 'Please select business type' })
    @IsNotEmpty({ message: 'Please select business type' })
    businessType: BusinessType;

    // ==================== LOCAL SELLER FIELDS ====================

    @ValidateIf((o) => o.businessType === BusinessType.LOCAL_SELLER)
    @IsNotEmpty({ message: 'Full name is required' })
    @IsString()
    @MaxLength(100)
    sellerFullName?: string;

    @ValidateIf((o) => o.businessType === BusinessType.LOCAL_SELLER)
    @IsNotEmpty({ message: 'WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    sellerWhatsappNumber?: string;

    @ValidateIf((o) => o.businessType === BusinessType.LOCAL_SELLER)
    @IsNotEmpty({ message: 'ID type is required' })
    @IsEnum(IdType)
    sellerIdType?: IdType;

    @ValidateIf((o) => o.businessType === BusinessType.LOCAL_SELLER && o.sellerIdType === IdType.NIC)
    @IsNotEmpty({ message: 'NIC number is required' })
    @IsString()
    @Matches(/^([0-9]{9}[vVxX]|[0-9]{12})$/, {
        message: 'Invalid NIC number',
    })
    sellerNicNumber?: string;

    @ValidateIf((o) => o.businessType === BusinessType.LOCAL_SELLER && o.sellerIdType === IdType.PASSPORT)
    @IsNotEmpty({ message: 'Passport number is required' })
    @IsString()
    @MaxLength(20)
    sellerPassportNumber?: string;

    // Note: File uploads (NIC front, back, passport) will be handled separately via multipart/form-data

    // ==================== COMPANY FIELDS ====================

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Legal name is required' })
    @IsString()
    @MaxLength(200)
    legalName?: string;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Legal form is required' })
    @IsString()
    @MaxLength(100)
    legalForm?: string;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Business registration number is required' })
    @IsString()
    @MaxLength(50)
    businessRegistrationNumber?: string;

    // Note: Business registration certificate will be handled via file upload

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Person in charge full name is required' })
    @IsString()
    @MaxLength(100)
    picFullName?: string;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Business WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    businessWhatsappNumber?: string;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Person in charge ID type is required' })
    @IsEnum(IdType)
    picIdType?: IdType;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY && o.picIdType === IdType.NIC)
    @IsNotEmpty({ message: 'Person in charge NIC number is required' })
    @IsString()
    @Matches(/^([0-9]{9}[vVxX]|[0-9]{12})$/, {
        message: 'Invalid NIC number',
    })
    picNicNumber?: string;

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY && o.picIdType === IdType.PASSPORT)
    @IsNotEmpty({ message: 'Person in charge passport number is required' })
    @IsString()
    @MaxLength(20)
    picPassportNumber?: string;

    // ==================== FILE UPLOAD FIELDS ====================
    // These fields are populated by FileFieldsInterceptor from multipart/form-data
    // They should not be validated here as they are handled separately

    @IsOptional()
    sellerNicFront?: any;

    @IsOptional()
    sellerNicBack?: any;

    @IsOptional()
    sellerPassport?: any;

    @IsOptional()
    businessRegistrationCert?: any;

    @IsOptional()
    picNicFront?: any;

    @IsOptional()
    picNicBack?: any;

    @IsOptional()
    picPassport?: any;

    // Note: PIC documents will be handled via file upload
}
