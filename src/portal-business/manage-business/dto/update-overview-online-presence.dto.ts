import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateOverviewOnlinePresenceDto {
  @ApiPropertyOptional({ nullable: true, maxLength: 500, example: 'portal.lk' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  website?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'facebook.com/store',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  facebook?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'instagram.com/yourstore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  instagram?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'youtube.com/@yourstore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  youtube?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'tiktok.com/@yourstore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  tiktok?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'x.com/yourstore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  x?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    example: 'linkedin.com/company/yourstore',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  linkedIn?: string | null;
}
