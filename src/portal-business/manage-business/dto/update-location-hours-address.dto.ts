import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateLocationHoursAddressDto {
  @ApiProperty({ example: 'No. 25, Main Street', maxLength: 200 })
  @IsString()
  @IsNotEmpty({ message: 'Address Line 1 is required' })
  @MaxLength(200)
  addressLine1: string;

  @ApiPropertyOptional({ example: 'Building 2B, Floor 3', maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  countryId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  provinceId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  districtId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  cityId: string;
}
