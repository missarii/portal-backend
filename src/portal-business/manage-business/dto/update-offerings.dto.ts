import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString } from 'class-validator';

export class UpdateOfferingsDto {
  @ApiProperty({
    type: [String],
    description: 'Full replace list of selected offering IDs (SERVICE and FOOD)',
  })
  @IsArray()
  @IsString({ each: true })
  offeringIds: string[];
}
