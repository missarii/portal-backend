import {
  IsEnum,
  IsString,
  IsBoolean,
  IsOptional,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { AddressTypeDto } from './create-address.dto';

export class UpdateAddressDto {
  @IsOptional()
  @IsEnum(AddressTypeDto, { message: 'type must be either HOME or WORK' })
  type?: AddressTypeDto;

  @IsOptional()
  @IsBoolean({ message: 'isDefault must be a boolean' })
  isDefault?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: 'contactName must be at least 2 characters' })
  @MaxLength(100, { message: 'contactName must not exceed 100 characters' })
  contactName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{7,15}$/, {
    message: 'contactNumber must be a valid phone number',
  })
  contactNumber?: string;

  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'addressLine1 must be at least 3 characters' })
  @MaxLength(200, { message: 'addressLine1 must not exceed 200 characters' })
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'addressLine2 must not exceed 200 characters' })
  addressLine2?: string;

  @IsOptional()
  @IsString()
  countryId?: string;

  @IsOptional()
  @IsString()
  provinceId?: string;

  @IsOptional()
  @IsString()
  districtId?: string;

  @IsOptional()
  @IsString()
  cityId?: string;
}
