import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export enum BusinessMediaKind {
  PROFILE = 'profile',
  COVER = 'cover',
}

export class UploadBusinessMediaDto {
  @ApiProperty({
    description: 'Public businessId (PP-LK-BS-...) of the listing to update',
  })
  @IsString()
  @IsNotEmpty({ message: 'businessId is required' })
  businessId: string;

  @ApiPropertyOptional({
    enum: BusinessMediaKind,
    default: BusinessMediaKind.PROFILE,
    description: 'Image kind: profile or cover',
  })
  @IsOptional()
  @IsEnum(BusinessMediaKind, { message: 'kind must be profile or cover' })
  kind?: BusinessMediaKind = BusinessMediaKind.PROFILE;
}
