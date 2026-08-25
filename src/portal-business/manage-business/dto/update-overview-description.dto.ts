import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class UpdateOverviewDescriptionDto {
  @ApiProperty({
    maxLength: 2000,
    description: 'Business description; empty string clears it',
  })
  @IsString()
  @MaxLength(2000)
  description: string;
}
