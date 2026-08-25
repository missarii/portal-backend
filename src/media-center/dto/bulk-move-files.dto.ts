import { IsArray, IsString, IsOptional, ArrayMinSize, ArrayMaxSize } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BulkMoveFilesDto {
  @ApiProperty({
    description: 'Array of file IDs to move',
    example: ['MFL-LK-EC-12345ABC', 'MFL-LK-EC-67890DEF'],
    type: [String],
    minItems: 1,
    maxItems: 100
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one file ID is required' })
  @ArrayMaxSize(100, { message: 'Cannot move more than 100 files at once' })
  @IsString({ each: true })
  fileIds: string[];

  @ApiProperty({
    description: 'Target folder ID (null or omit to move to root)',
    example: 'MF-LK-EC-12345ABC',
    required: false
  })
  @IsOptional()
  @IsString()
  targetFolderId?: string;
}
