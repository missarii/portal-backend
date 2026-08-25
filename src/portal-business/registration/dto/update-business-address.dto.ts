import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateBusinessAddressDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  addressLine1: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine2?: string;

  @ApiProperty()
  @IsString()
  countryId: string;

  @ApiProperty()
  @IsString()
  provinceId: string;

  @ApiProperty()
  @IsString()
  districtId: string;

  @ApiProperty()
  @IsString()
  cityId: string;

  @ApiProperty()
  @IsNumber()
  latitude: number;

  @ApiProperty()
  @IsNumber()
  longitude: number;
}
