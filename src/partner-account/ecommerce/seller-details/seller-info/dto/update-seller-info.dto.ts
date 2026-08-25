import {
    IsEnum,
    IsString,
    IsNotEmpty,
    MaxLength,
    Matches,
    ValidateIf,
    IsOptional,
} from 'class-validator';
import { IdType } from '@prisma/client';

/**
 * DTO for updating seller info (LOCAL_SELLER only)
 * Requires admin approval after submission
 */
export class UpdateSellerInfoDto {
    @IsNotEmpty({ message: 'Full name is required' })
    @IsString()
    @MaxLength(100)
    sellerFullName: string;

    @IsNotEmpty({ message: 'ID type is required' })
    @IsEnum(IdType)
    sellerIdType: IdType;

    @ValidateIf((o) => o.sellerIdType === IdType.NIC)
    @IsNotEmpty({ message: 'NIC number is required' })
    @IsString()
    @Matches(/^([0-9]{9}[vVxX]|[0-9]{12})$/, {
        message: 'Invalid NIC number',
    })
    sellerNicNumber?: string;

    @ValidateIf((o) => o.sellerIdType === IdType.PASSPORT)
    @IsNotEmpty({ message: 'Passport number is required' })
    @IsString()
    @MaxLength(20)
    sellerPassportNumber?: string;

    // File uploads will be handled via multipart/form-data
    // File upload fields (multipart/form-data). Keep optional so validation doesn't reject them
    @IsOptional()
    sellerNicFront?: any;

    @IsOptional()
    sellerNicBack?: any;

    @IsOptional()
    sellerPassport?: any;
}
