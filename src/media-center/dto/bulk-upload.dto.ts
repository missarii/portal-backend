import { IsString, IsOptional, IsArray, IsBoolean, MaxLength, ArrayMaxSize } from 'class-validator';

export class BulkUploadDto {
  @IsOptional()
  @IsString()
  folderId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Alt text cannot exceed 200 characters' })
  altText?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(10, { message: 'Cannot have more than 10 tags' })
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export interface BulkUploadResult {
  successful: {
    file: any;
    message: string;
  }[];
  failed: {
    filename: string;
    error: string;
  }[];
  summary: {
    total: number;
    successful: number;
    failed: number;
  };
}