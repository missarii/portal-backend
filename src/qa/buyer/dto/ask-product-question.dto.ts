import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * Buyer asks a question about a product. Matches the marketplace product page
 * "Ask a Question" input — the mockup caps it around 250px of text, so we keep a
 * generous 2000 character limit like the Portal Business question body.
 */
export class AskProductQuestionDto {
  @ApiProperty({ example: 'Is this product covered by a warranty?' })
  @IsString()
  @IsNotEmpty()
  @MinLength(5)
  @MaxLength(2000)
  body: string;
}