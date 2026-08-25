import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdateOverviewPhoneChannelDto {
  @ApiPropertyOptional({
    example: '+94',
    description: 'Defaults to +94 when omitted',
  })
  @IsOptional()
  @IsString()
  countryCode?: string;

  @ApiProperty({
    example: '0112345678',
    description: 'Landline or fax number (local or with country prefix)',
  })
  @IsString()
  @IsNotEmpty({ message: 'number is required' })
  number: string;
}
