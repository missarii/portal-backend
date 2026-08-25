import { IsString, IsOptional, IsBoolean, MaxLength, MinLength } from 'class-validator';

export class UpdateFolderDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'Folder name cannot be empty' })
  @MaxLength(50, { message: 'Folder name cannot exceed 50 characters' })
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Description cannot exceed 200 characters' })
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}