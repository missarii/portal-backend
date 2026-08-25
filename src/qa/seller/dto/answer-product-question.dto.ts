import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/** Seller submits an answer to a buyer's PENDING product question. */
export class AnswerProductQuestionDto {
  @ApiProperty({ example: 'Yes, this product includes a 12-month manufacturer warranty.' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(2000)
  body: string;
}