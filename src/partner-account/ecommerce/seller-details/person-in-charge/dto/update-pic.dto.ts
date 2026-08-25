import {
    IsEnum,
    IsString,
    IsNotEmpty,
    MaxLength,
    Matches,
    ValidateIf,
} from 'class-validator';
import { IdType } from '@prisma/client';

/**
 * DTO for updating person in charge (COMPANY only)
 * Requires admin approval after submission
 */
export class UpdatePicDto {
    @IsNotEmpty({ message: 'Full name is required' })
    @IsString()
    @MaxLength(100)
    picFullName: string;

    @IsNotEmpty({ message: 'ID type is required' })
    @IsEnum(IdType)
    picIdType: IdType;

    @ValidateIf((o) => o.picIdType === IdType.NIC)
    @IsNotEmpty({ message: 'NIC number is required' })
    @IsString()
    @Matches(/^([0-9]{9}[vVxX]|[0-9]{12})$/, {
        message: 'Invalid NIC number',
    })
    picNicNumber?: string;

    @ValidateIf((o) => o.picIdType === IdType.PASSPORT)
    @IsNotEmpty({ message: 'Passport number is required' })
    @IsString()
    @MaxLength(20)
    picPassportNumber?: string;

    // File uploads will be handled via multipart/form-data
    // picNicFront?: any;
    // picNicBack?: any;
    // picPassport?: any;
}
