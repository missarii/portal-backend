import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessContactChannelKind,
  BusinessContactDesignation,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class BusinessContactChannelInputDto {
  @ApiProperty({ enum: BusinessContactChannelKind })
  @IsEnum(BusinessContactChannelKind)
  kind: BusinessContactChannelKind;

  @ApiProperty({ example: '+94' })
  @IsString()
  countryCode: string;

  @ApiProperty({ example: '771234567' })
  @IsString()
  number: string;

  @ApiProperty({ example: '+94771234567' })
  @IsString()
  e164: string;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateBusinessContactDto {
  @ApiProperty()
  @IsString()
  contactPersonName: string;

  @ApiProperty({ enum: BusinessContactDesignation })
  @IsEnum(BusinessContactDesignation)
  designation: BusinessContactDesignation;

  @ApiProperty({
    type: [BusinessContactChannelInputDto],
    description: 'Must include at least one MOBILE and one WHATSAPP',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => BusinessContactChannelInputDto)
  channels: BusinessContactChannelInputDto[];
}
