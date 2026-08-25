import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateProfessionalAssociationDto {
  @ApiProperty({ maxLength: 50, example: 'Chartered accountants society' })
  @IsString()
  @IsNotEmpty({ message: 'name is required' })
  @MaxLength(50)
  name: string;
}
