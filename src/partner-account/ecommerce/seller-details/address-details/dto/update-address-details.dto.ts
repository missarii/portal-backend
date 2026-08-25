import {
    IsNotEmpty,
    IsString,
    IsBoolean,
    IsOptional,
    MaxLength,
    Matches,
    IsNumber,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { IsValidSriLankaLatitude, IsValidSriLankaLongitude } from '../../../../../common/decorators/is-valid-coordinates.decorator';

/**
 * DTO for updating seller address details (Account Section)
 * Requires admin approval after submission
 * 24-hour cooldown after admin approval
 */
export class UpdateAddressDetailsDto {
    // ==================== BUSINESS ADDRESS (Always Required) ====================

    @IsNotEmpty({ message: 'Business contact name is required' })
    @IsString({ message: 'Business contact name must be a string' })
    @MaxLength(200, {
        message: 'Business contact name must not exceed 200 characters',
    })
    @Transform(({ value }) => value?.trim())
    businessContactName: string;

    @IsNotEmpty({ message: 'Business contact number is required' })
    @IsString({ message: 'Business contact number must be a string' })
    @Matches(/^7[0-9]{8}$/, {
        message:
            'Business contact number must be a valid Sri Lankan mobile number (9 digits starting with 7)',
    })
    businessContactNumber: string;

    @IsNotEmpty({ message: 'Business address line 1 is required' })
    @IsString({ message: 'Business address line 1 must be a string' })
    @MaxLength(500, {
        message: 'Business address line 1 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    businessAddressLine1: string;

    @IsOptional()
    @IsString({ message: 'Business address line 2 must be a string' })
    @MaxLength(500, {
        message: 'Business address line 2 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    businessAddressLine2?: string;

    @IsNotEmpty({ message: 'Business country is required' })
    @IsString({ message: 'Business country ID must be a string' })
    businessCountryId: string;

    @IsNotEmpty({ message: 'Business province is required' })
    @IsString({ message: 'Business province ID must be a string' })
    businessProvinceId: string;

    @IsNotEmpty({ message: 'Business district is required' })
    @IsString({ message: 'Business district ID must be a string' })
    businessDistrictId: string;

    @IsNotEmpty({ message: 'Business city is required' })
    @IsString({ message: 'Business city ID must be a string' })
    businessCityId: string;

    @IsNotEmpty({ message: 'Business location (map pinpoint) latitude is required' })
    @Type(() => Number)
    @IsNumber({}, { message: 'Business latitude must be a number' })
    @IsValidSriLankaLatitude()
    businessLatitude: number;

    @IsNotEmpty({ message: 'Business location (map pinpoint) longitude is required' })
    @Type(() => Number)
    @IsNumber({}, { message: 'Business longitude must be a number' })
    @IsValidSriLankaLongitude()
    businessLongitude: number;

    // ==================== WAREHOUSE ADDRESS ====================

    @IsBoolean({ message: 'Warehouse same as business must be a boolean' })
    isWarehouseSameAsBusiness: boolean;

    // Warehouse fields (required only if isWarehouseSameAsBusiness is false)
    @IsOptional()
    @IsString({ message: 'Warehouse contact name must be a string' })
    @MaxLength(200, {
        message: 'Warehouse contact name must not exceed 200 characters',
    })
    @Transform(({ value }) => value?.trim())
    warehouseContactName?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse contact number must be a string' })
    @Matches(/^7[0-9]{8}$/, {
        message:
            'Warehouse contact number must be a valid Sri Lankan mobile number (9 digits starting with 7)',
    })
    warehouseContactNumber?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse address line 1 must be a string' })
    @MaxLength(500, {
        message: 'Warehouse address line 1 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    warehouseAddressLine1?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse address line 2 must be a string' })
    @MaxLength(500, {
        message: 'Warehouse address line 2 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    warehouseAddressLine2?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse country ID must be a string' })
    warehouseCountryId?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse province ID must be a string' })
    warehouseProvinceId?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse district ID must be a string' })
    warehouseDistrictId?: string;

    @IsOptional()
    @IsString({ message: 'Warehouse city ID must be a string' })
    warehouseCityId?: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber({}, { message: 'Warehouse latitude must be a number if provided' })
    @IsValidSriLankaLatitude()
    warehouseLatitude?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber({}, { message: 'Warehouse longitude must be a number if provided' })
    @IsValidSriLankaLongitude()
    warehouseLongitude?: number;

    // ==================== RETURN ADDRESS ====================

    @IsBoolean({ message: 'Return same as business must be a boolean' })
    isReturnSameAsBusiness: boolean;

    // Return fields (required only if isReturnSameAsBusiness is false)
    @IsOptional()
    @IsString({ message: 'Return contact name must be a string' })
    @MaxLength(200, {
        message: 'Return contact name must not exceed 200 characters',
    })
    @Transform(({ value }) => value?.trim())
    returnContactName?: string;

    @IsOptional()
    @IsString({ message: 'Return contact number must be a string' })
    @Matches(/^7[0-9]{8}$/, {
        message:
            'Return contact number must be a valid Sri Lankan mobile number (9 digits starting with 7)',
    })
    returnContactNumber?: string;

    @IsOptional()
    @IsString({ message: 'Return address line 1 must be a string' })
    @MaxLength(500, {
        message: 'Return address line 1 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    returnAddressLine1?: string;

    @IsOptional()
    @IsString({ message: 'Return address line 2 must be a string' })
    @MaxLength(500, {
        message: 'Return address line 2 must not exceed 500 characters',
    })
    @Transform(({ value }) => value?.trim())
    returnAddressLine2?: string;

    @IsOptional()
    @IsString({ message: 'Return country ID must be a string' })
    returnCountryId?: string;

    @IsOptional()
    @IsString({ message: 'Return province ID must be a string' })
    returnProvinceId?: string;

    @IsOptional()
    @IsString({ message: 'Return district ID must be a string' })
    returnDistrictId?: string;

    @IsOptional()
    @IsString({ message: 'Return city ID must be a string' })
    returnCityId?: string;

    @IsOptional()
    @Type(() => Number)
    @IsNumber({}, { message: 'Return latitude must be a number if provided' })
    @IsValidSriLankaLatitude()
    returnLatitude?: number;

    @IsOptional()
    @Type(() => Number)
    @IsNumber({}, { message: 'Return longitude must be a number if provided' })
    @IsValidSriLankaLongitude()
    returnLongitude?: number;
}
