import {
    IsEnum,
    IsNotEmpty,
    IsString,
    MaxLength,
    Matches,
    ValidateIf,
} from 'class-validator';
import { BusinessType, IdType } from '@prisma/client';

/**
 * DTO for changing business type from LOCAL_SELLER to COMPANY
 * Only LOCAL_SELLER → COMPANY is allowed (not vice versa)
 *
 * Pre-submission requirements (separate endpoints):
 * 1. Mobile or email OTP verification → grants businessTypeChangeAuthExpiresAt window
 * 2. WhatsApp OTP verification for new business WhatsApp → stored as pendingBusinessTypeWhatsappNumber
 *
 * Both must be completed before this DTO is accepted.
 * Requires admin approval after submission.
 */
export class ChangeBusinessTypeDto {
    @IsNotEmpty({ message: 'Business type is required' })
    @IsEnum(BusinessType)
    businessType: BusinessType;

    // ==================== COMPANY FIELDS (Required when changing to COMPANY) ====================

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

    // ==================== PERSON IN CHARGE FIELDS (Required when changing to COMPANY) ====================

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Person in charge full name is required' })
    @IsString()
    @MaxLength(100)
    picFullName?: string;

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

    // ==================== BUSINESS WHATSAPP ====================

    @ValidateIf((o) => o.businessType === BusinessType.COMPANY)
    @IsNotEmpty({ message: 'Business WhatsApp number is required' })
    @IsString()
    @Matches(/^7[0-9]{8}$/, {
        message: 'Invalid WhatsApp number format. Must be 9 digits starting with 7',
    })
    businessWhatsappNumber?: string;

    // File uploads will be handled via multipart/form-data
    // businessRegistrationCert?: any;
    // picNicFront?: any;
    // picNicBack?: any;
    // picPassport?: any;
}
