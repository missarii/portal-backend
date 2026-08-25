import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString } from 'class-validator';

export class UpdateOverviewRelatedCategoryDto {
  @ApiProperty({
    type: [String],
    description:
      'Active L2/L3 category ids to set as related (replace-all). Empty array clears.',
  })
  @IsArray()
  @IsString({ each: true })
  categoryIds: string[];
}
