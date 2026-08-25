import { IsArray, IsString, IsOptional, ArrayMinSize, ArrayMaxSize } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class BulkCopyFilesDto {
  @ApiProperty({
    description: 'Array of file IDs to copy',
    example: ['MFL-LK-EC-12345ABC', 'MFL-LK-EC-67890DEF'],
    type: [String],
    minItems: 1,
    maxItems: 50
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one file ID is required' })
  @ArrayMaxSize(50, { message: 'Cannot copy more than 50 files at once' })
  @IsString({ each: true })
  fileIds: string[];

  @ApiProperty({
    description: 'Target folder ID (null or omit to copy to root)',
    example: 'MF-LK-EC-12345ABC',
    required: false
  })
  @IsOptional()
  @IsString()
  targetFolderId?: string;
}
