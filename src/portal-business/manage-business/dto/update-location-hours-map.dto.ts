import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, Max, Min } from 'class-validator';

export class UpdateLocationHoursMapDto {
  @ApiProperty({ example: 7.41 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 79.87 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;
}
