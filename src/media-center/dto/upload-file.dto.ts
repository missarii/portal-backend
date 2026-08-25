import { IsString, IsOptional, IsArray, IsBoolean, MaxLength } from 'class-validator';

export class UploadFileDto {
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
  tags?: string[];

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}