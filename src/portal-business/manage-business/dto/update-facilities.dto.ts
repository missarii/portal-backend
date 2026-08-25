import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString } from 'class-validator';

export class UpdateFacilitiesDto {
  @ApiProperty({
    type: [String],
    description: 'Full replace list of selected facility IDs',
  })
  @IsArray()
  @IsString({ each: true })
  facilityIds: string[];
}
