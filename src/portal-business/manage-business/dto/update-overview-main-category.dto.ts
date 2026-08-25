import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateOverviewMainCategoryDto {
  @ApiProperty({ description: 'Must be an active L1 BusinessCategory id' })
  @IsString()
  @IsNotEmpty({ message: 'mainCategoryId is required' })
  mainCategoryId: string;
}
